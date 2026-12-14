#!/usr/bin/env python3
"""Deterministic metrics for one Claude Code session: tokens, agents, order, overlap.

Usage: python3 -I metrics.py [SESSION_ID] [--project-dir DIR] [--since ISO_TIME]
                            [--prices PRICES_JSON] [--ledger CSV] [--topic TEXT] [--top-rec TEXT]
Default session = most recently modified *.jsonl in the project dir.
--since keeps only agents started (and main-session rows written) at or after that time: one batch.
--prices: {"<model substring>": {"in": $/Mtok, "out": .., "cache_read": .., "cache_write": ..}}; no prices -> cost null.
Prints JSON to stdout. Never prints transcript text, only counts, names and paths.
"""
import argparse, csv, json, os, re, sys
from collections import Counter, defaultdict
from datetime import datetime
from pathlib import Path


def project_dir_for(root: str) -> Path:
    # Claude Code names the folder after the project path with every non-alphanumeric char -> "-".
    return Path.home() / ".claude" / "projects" / re.sub(r"[^A-Za-z0-9]", "-", root)


def read_jsonl(path: Path):
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if line:
                try:
                    yield json.loads(line)
                except json.JSONDecodeError:
                    continue


def ts(s):
    return datetime.fromisoformat(s.replace("Z", "+00:00")) if s else None


def usage_totals(rows):
    """Sum usage once per message.id: streamed content blocks repeat the same message and usage."""
    per_id = {}
    for d in rows:
        m = d.get("message")
        if d.get("type") == "assistant" and isinstance(m, dict) and m.get("usage"):
            per_id[m.get("id") or d.get("uuid")] = m["usage"]
    t = Counter()
    for u in per_id.values():
        for k in ("input_tokens", "output_tokens", "cache_read_input_tokens", "cache_creation_input_tokens"):
            t[k] += u.get(k) or 0
    t["llm_calls"] = len(per_id)
    total_in = t["input_tokens"] + t["cache_read_input_tokens"] + t["cache_creation_input_tokens"]
    t["total_input"] = total_in
    t["cache_hit_ratio"] = round(t["cache_read_input_tokens"] / total_in, 3) if total_in else 0
    return dict(t)


def cost_of(u, model, prices):
    p = next((v for k, v in (prices or {}).items() if model and k in model), None)
    if not p:
        return None
    return round((u.get("input_tokens", 0) * p.get("in", 0) + u.get("output_tokens", 0) * p.get("out", 0)
                  + u.get("cache_read_input_tokens", 0) * p.get("cache_read", 0)
                  + u.get("cache_creation_input_tokens", 0) * p.get("cache_write", 0)) / 1e6, 4)


DENIAL = re.compile(r"permission|denied|rejected|not allowed", re.I)


def failures(rows):
    """Tool results flagged is_error, split into permission denials and other errors."""
    out = Counter()
    for d in rows:
        m = d.get("message")
        if d.get("type") == "user" and isinstance(m, dict) and isinstance(m.get("content"), list):
            for c in m["content"]:
                if isinstance(c, dict) and c.get("is_error"):
                    text = c.get("content")
                    text = json.dumps(text) if not isinstance(text, str) else text
                    out["tool_denied" if DENIAL.search(text[:500]) else "tool_error"] += 1
    return dict(out)


def model_of(rows):
    for d in rows:
        m = d.get("message")
        if d.get("type") == "assistant" and isinstance(m, dict) and m.get("model"):
            return m["model"]
    return None


def tool_uses(rows):
    for d in rows:
        m = d.get("message")
        if d.get("type") == "assistant" and isinstance(m, dict):
            for b in m.get("content") or []:
                if isinstance(b, dict) and b.get("type") == "tool_use":
                    yield d, b


def analyse(session_file: Path, since: str | None = None, prices: dict | None = None):
    since_dt = ts(since) if since else None
    keep = lambda d: not since_dt or not d.get("timestamp") or ts(d["timestamp"]) >= since_dt
    main_rows = [d for d in read_jsonl(session_file) if keep(d)]
    sub_dir = session_file.with_suffix("") / "subagents"
    journals = {}
    for f in sorted(sub_dir.glob("agent-*.jsonl")) if sub_dir.is_dir() else []:
        meta_f = f.with_name(f.stem + ".meta.json")
        journals[f.stem.removeprefix("agent-")] = (list(read_jsonl(f)), json.loads(meta_f.read_text()) if meta_f.exists() else {})

    # Spawns/resumes can come from the main session or from a parent agent (nested agents).
    spawns, sends, asks = {}, Counter(), 0
    seen_tool_ids = set()
    for owner, rows in [("main", main_rows)] + [(aid, r) for aid, (r, _) in journals.items()]:
        for d, b in tool_uses(rows):
            if b["id"] in seen_tool_ids:
                continue
            seen_tool_ids.add(b["id"])
            name, inp = b["name"], b.get("input") or {}
            if name in ("Agent", "Task"):
                spawns[b["id"]] = {"type": inp.get("subagent_type") or "general-purpose",
                                   "description": inp.get("description"), "parent": owner}
            elif name == "SendMessage":
                sends[inp.get("to")] += 1
            elif name == "AskUserQuestion" and owner == "main":
                asks += 1

    agents, reads = [], defaultdict(set)
    for agent_id, (rows, meta) in journals.items():
        stamps = [ts(d["timestamp"]) for d in rows if d.get("timestamp")]
        if since_dt and (not stamps or min(stamps) < since_dt):
            continue
        tools = Counter()
        for d, b in tool_uses(rows):
            tools[b["name"]] += 1
            p = (b.get("input") or {}).get("file_path")
            if b["name"] == "Read" and p:
                reads[p].add(agent_id)
        spawn = spawns.get(meta.get("toolUseId"), {})
        usage = usage_totals(rows)
        model = meta.get("model") or model_of(rows)
        agents.append({
            "agent_id": agent_id,
            "type": meta.get("agentType") or spawn.get("type"),
            "description": meta.get("description") or spawn.get("description"),
            "model": model,
            "depth": meta.get("spawnDepth") or 1,
            "parent": spawn.get("parent", "main"),
            "stopped_by_user": bool(meta.get("stoppedByUser")),
            "start": min(stamps).isoformat() if stamps else None,
            "end": max(stamps).isoformat() if stamps else None,
            "duration_s": round((max(stamps) - min(stamps)).total_seconds()) if stamps else 0,
            "resumed": sends.get(agent_id, 0),
            "tool_calls": dict(tools),
            "failures": failures(rows),
            "usage": usage,
            "cost_usd": cost_of(usage, model, prices),
        })
    agents.sort(key=lambda a: a["start"] or "")
    for i, a in enumerate(agents, 1):
        a["order"] = i

    main_usage = usage_totals(main_rows)
    main_cost = cost_of(main_usage, model_of(main_rows), prices)
    costs = [main_cost] + [a["cost_usd"] for a in agents]
    starts = [ts(a["start"]) for a in agents if a["start"]]
    ends = [ts(a["end"]) for a in agents if a["end"]]
    wall = (max(ends) - min(starts)).total_seconds() if starts and ends else 0
    longest = max(agents, key=lambda a: a["duration_s"], default=None)
    return {
        "session": session_file.stem,
        "since": since,
        "main_usage": main_usage,
        "main_failures": failures(main_rows),
        "agents_count": len(agents),
        "nested_count": sum(1 for a in agents if a["depth"] > 1),
        "max_depth": max((a["depth"] for a in agents), default=0),
        "agents": agents,
        "max_parallel": max_overlap(agents),
        "agents_wall_s": round(wall),
        # sum of agent spans / wall time of the batch: 1.0 = fully serial, N = N agents at once on average
        "parallelism_factor": round(sum(a["duration_s"] for a in agents) / wall, 2) if wall else None,
        "critical_path": {"agent_id": longest["agent_id"], "type": longest["type"],
                          "duration_s": longest["duration_s"]} if longest else None,
        "cost_usd": round(sum(costs), 4) if all(c is not None for c in costs) else None,
        "questions_asked_by_main": asks,
        "duplicate_reads": {p: sorted(ids) for p, ids in reads.items() if len(ids) > 1},
        "session_total_tokens": main_usage["total_input"] + main_usage["output_tokens"]
        + sum(a["usage"]["total_input"] + a["usage"]["output_tokens"] for a in agents),
    }


def max_overlap(agents):
    events = []
    for a in agents:
        if a["start"] and a["end"]:
            events += [(a["start"], 1), (a["end"], -1)]
    cur = best = 0
    for _, delta in sorted(events, key=lambda e: (e[0], e[1])):
        cur += delta
        best = max(best, cur)
    return best


def append_ledger(path: Path, r: dict, topic: str, top_rec: str):
    new = not path.exists()
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "a", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        if new:
            w.writerow(["date", "session", "topic", "agents", "nested", "max_parallel", "parallelism_factor",
                        "total_tokens", "main_output_tokens", "cache_hit_ratio_main", "cost_usd", "resumes",
                        "stopped", "tool_errors", "tool_denied", "top_recommendation"])
        fails = Counter(r["main_failures"])
        for a in r["agents"]:
            fails.update(a["failures"])
        w.writerow([datetime.now().date().isoformat(), r["session"], topic, r["agents_count"], r["nested_count"],
                    r["max_parallel"], r["parallelism_factor"], r["session_total_tokens"],
                    r["main_usage"]["output_tokens"], r["main_usage"]["cache_hit_ratio"], r["cost_usd"],
                    sum(a["resumed"] for a in r["agents"]), sum(a["stopped_by_user"] for a in r["agents"]),
                    fails["tool_error"], fails["tool_denied"], top_rec])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("session", nargs="?")
    ap.add_argument("--project-dir")
    ap.add_argument("--ledger")
    ap.add_argument("--topic", default="")
    ap.add_argument("--top-rec", default="", help="headline recommendation for the ledger row")
    ap.add_argument("--since", help="ISO time; analyse only the batch from then on")
    ap.add_argument("--prices", help="JSON file with per-model $/Mtok (verify via the claude-api skill)")
    args = ap.parse_args()
    pdir = Path(args.project_dir) if args.project_dir else project_dir_for(os.environ.get("CLAUDE_PROJECT_DIR") or os.getcwd())
    if args.session:
        sf = pdir / f"{args.session}.jsonl"
    else:
        files = sorted(pdir.glob("*.jsonl"), key=lambda p: p.stat().st_mtime)
        if not files:
            sys.exit(f"no session transcripts in {pdir}")
        sf = files[-1]
    if not sf.exists():
        sys.exit(f"session transcript not found: {sf}")
    prices = json.loads(Path(args.prices).read_text()) if args.prices else None
    r = analyse(sf, args.since, prices)
    if r["agents_count"] == 0:
        print(f"note: no subagent journals in scope for {sf.stem}" + (f" since {args.since}" if args.since else ""),
              file=sys.stderr)
    if args.ledger:
        append_ledger(Path(args.ledger), r, args.topic, args.top_rec)
    json.dump(r, sys.stdout, indent=2, ensure_ascii=False)
    print()


if __name__ == "__main__":
    main()
