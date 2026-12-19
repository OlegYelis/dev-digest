#!/usr/bin/env python3
"""Self-check for metrics.py on a synthetic session. Run: python3 -I test_metrics.py"""
import json, sys, tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from metrics import analyse  # noqa: E402

U = {"input_tokens": 10, "output_tokens": 5, "cache_read_input_tokens": 80, "cache_creation_input_tokens": 10}
T = "2026-01-01T00:{}Z"


def asst(mid, t, content, model="claude-x"):
    return {"type": "assistant", "timestamp": t, "message": {"id": mid, "model": model, "usage": U, "content": content}}


def result(t, is_error=False, text="ok"):
    return {"type": "user", "timestamp": t,
            "message": {"content": [{"type": "tool_result", "is_error": is_error, "content": text}]}}


def tool(tid, name, **inp):
    return {"type": "tool_use", "id": tid, "name": name, "input": inp}


def write(path, rows):
    path.write_text("\n".join(json.dumps(r) for r in rows))


with tempfile.TemporaryDirectory() as d:
    sf = Path(d) / "s1.jsonl"
    write(sf, [asst("m1", T.format("00:00"), [{"type": "text", "text": "hi"}]),
               asst("m1", T.format("00:00"), [tool("tu1", "Agent", subagent_type="spec-creator", description="x")]),
               asst("m2", T.format("01:00"), [tool("tu2", "SendMessage", to="abc")]),
               result(T.format("01:01"), True, "Permission for this action was denied")])
    sub = sf.with_suffix("") / "subagents"
    sub.mkdir(parents=True)
    # abc: top-level, spawns nested "nst"; def: top-level, overlaps abc, has a tool error
    write(sub / "agent-abc.jsonl", [asst("a1", T.format("00:10"), [tool("r1", "Read", file_path="/a.md"),
                                                                  tool("tu3", "Agent", subagent_type="researcher")]),
                                    result(T.format("00:50"))])
    write(sub / "agent-def.jsonl", [asst("d1", T.format("00:20"), [tool("r2", "Read", file_path="/a.md")]),
                                    result(T.format("00:30"), True, "boom")])
    write(sub / "agent-nst.jsonl", [asst("n1", T.format("00:15"), []), result(T.format("00:25"))])
    (sub / "agent-abc.meta.json").write_text(json.dumps({"agentType": "spec-creator", "toolUseId": "tu1"}))
    (sub / "agent-nst.meta.json").write_text(json.dumps({"agentType": "researcher", "toolUseId": "tu3", "spawnDepth": 2}))

    prices = {"claude-x": {"in": 1e6, "out": 0, "cache_read": 0, "cache_write": 0}}  # $1 per input token
    r = analyse(sf, prices=prices)
    assert r["main_usage"]["llm_calls"] == 2, r["main_usage"]  # m1 streamed twice -> counted once
    assert r["main_usage"]["output_tokens"] == 10
    assert r["main_usage"]["cache_hit_ratio"] == 0.8
    assert r["main_failures"] == {"tool_denied": 1}
    assert r["agents_count"] == 3 and r["nested_count"] == 1 and r["max_depth"] == 2
    a = {x["agent_id"]: x for x in r["agents"]}
    assert a["nst"]["parent"] == "abc" and a["abc"]["parent"] == "main"
    assert a["abc"]["resumed"] == 1 and a["abc"]["order"] == 1 and a["abc"]["duration_s"] == 40
    assert a["def"]["failures"] == {"tool_error": 1}
    assert r["duplicate_reads"] == {"/a.md": ["abc", "def"]}
    assert r["max_parallel"] == 3
    assert r["agents_wall_s"] == 40 and r["parallelism_factor"] == 1.5  # (40+10+10)/40
    assert r["critical_path"]["agent_id"] == "abc"
    assert r["session_total_tokens"] == 5 * 105
    assert a["abc"]["cost_usd"] == 10 and r["cost_usd"] == 50  # 5 calls x 10 input tokens x $1

    r2 = analyse(sf, since=T.format("00:12"))
    assert sorted(x["agent_id"] for x in r2["agents"]) == ["def", "nst"]
    assert r2["main_usage"]["llm_calls"] == 1 and r2["cost_usd"] is None
    print("ok")
