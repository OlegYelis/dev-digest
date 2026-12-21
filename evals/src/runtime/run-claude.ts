/**
 * The headless turn-loop driver. Runs one Claude Agent SDK session on the subscription and
 * extracts what the session ACTUALLY did (tools, subagents, skills, reads) — not its prose.
 */

import { existsSync, realpathSync } from "node:fs";
import { isAbsolute, join, relative, resolve } from "node:path";
import { query, type Options } from "@anthropic-ai/claude-agent-sdk";
import { DISALLOWED_TOOLS, EVAL_MODEL, MAX_TURNS, SPAWN_TOOLS } from "../config.js";
import { REPO_ROOT } from "../artifacts/paths.js";
import { subscriptionEnv } from "./env.js";

export interface Metrics {
  durationMs: number;
  inputTokens: number;
  outputTokens: number;
  /** Total tool_use blocks seen (NOT deduplicated — a measure of work done). */
  toolCallCount: number;
}

export interface Result {
  text: string;
  toolsUsed: string[];
  subagents: string[];
  /** Skills activated via the Skill tool (workflow mode); name may be "plugin:skill". */
  skillsInvoked: string[];
  filesRead: string[];
  numTurns: number;
  isError: boolean;
  metrics: Metrics;
}

export interface RunOptions {
  systemPrompt?: string;
  allowedTools?: string[];
  maxTurns?: number;
  cwd?: string;
  model?: string;
  /** ["project"] loads on-disk CLAUDE.md + skills/agents; default [] keeps the run isolated. */
  settingSources?: Array<"user" | "project" | "local">;
  /**
   * Deny Read/Grep/Glob on any path outside `cwd` (PreToolUse hook) and drop such reads from the
   * trace. A contrast control in an empty tmpdir otherwise reaches the real repo by absolute path.
   */
  confineToCwd?: boolean;
  /**
   * Early-stop hook. Called after every tool_use with the trace collected SO FAR; return true to
   * end the session immediately. Lets a dispatch/trace case stop the moment its evidence is in
   * (e.g. the subagent was launched) instead of waiting for a heavy nested subagent to finish.
   * On an early stop the run is NOT an error and metrics reflect only what ran before the stop.
   */
  stopWhen?: (partial: Pick<Result, "subagents" | "filesRead" | "skillsInvoked" | "toolsUsed">) => boolean;
}

/** True when `p` (absolute, or relative to `root`) resolves inside `root`. */
export function isInside(root: string, p: string): boolean {
  const rel = relative(root, resolve(root, p));
  return rel === "" || (!rel.startsWith("..") && !isAbsolute(rel));
}

/** The path a Read/Grep/Glob call touches, or undefined if it only uses the cwd. */
function toolPath(name: string, input: any): string | undefined {
  if (name === "Read") return input?.file_path ?? input?.path;
  if (name === "Grep") return input?.path;
  // The pattern itself can escape (`/etc/**`, `../../x/**`), so check it joined onto its base path.
  if (name === "Glob") {
    const pattern: string = input?.pattern ?? "";
    return isAbsolute(pattern) ? pattern : join(input?.path ?? "", pattern) || undefined;
  }
  return undefined;
}

/** Run one headless Claude turn-loop and extract what it ACTUALLY did (not its prose). */
export async function runClaude(prompt: string, opts: RunOptions = {}): Promise<Result> {
  const allowedTools = opts.allowedTools ?? [];
  // With no tools, a subagent/skill prompt that says "read files" will loop on denied tool
  // calls until max-turns. For these content-only evals the input is already in the prompt,
  // so tell the model to answer directly.
  let systemPrompt = opts.systemPrompt;
  if (allowedTools.length === 0) {
    const directive =
      "\n\nYou have NO tools available in this session. Do not attempt any tool calls. " +
      "Answer directly and completely from the information given in the prompt.";
    systemPrompt = (systemPrompt ?? "") + directive;
  }

  const cwd = opts.cwd ?? REPO_ROOT;
  const root = existsSync(cwd) ? realpathSync(cwd) : cwd;
  const escapes = (name: string, input: unknown) => {
    const p = toolPath(name, input);
    return p !== undefined && !isInside(root, existsSync(p) ? realpathSync(p) : p);
  };

  const reads: string[] = [];

  const options: Options = {
    model: opts.model ?? EVAL_MODEL,
    maxTurns: opts.maxTurns ?? MAX_TURNS,
    // S5 (plans/18-security-fixes.md): `bypassPermissions` approves EVERY tool
    // call, so `allowedTools` was only a hint and the model under test could
    // run Bash/Write in the checkout. `dontAsk` denies anything not in
    // `allowedTools`; `disallowedTools` removes the mutating tools outright as
    // a second line, including for any subagent the session spawns.
    permissionMode: "dontAsk",
    systemPrompt,
    allowedTools,
    disallowedTools: [...DISALLOWED_TOOLS],
    cwd,
    hooks: {
      // A nested CLAUDE.md (e.g. server/CLAUDE.md) is auto-loaded when the model touches that
      // folder, with no Read call — count it as read, or routing cases miss a followed rule.
      InstructionsLoaded: [
        {
          hooks: [
            async (input: any) => {
              const fp = input.file_path;
              if (input.load_reason === "nested_traversal" && fp && !(opts.confineToCwd && escapes("Read", { file_path: fp })))
                reads.push(existsSync(fp) ? realpathSync(fp) : fp);
              return {};
            },
          ],
        },
      ],
      ...(opts.confineToCwd
        ? {
            PreToolUse: [
              {
                hooks: [
                  async (input: any) =>
                    escapes(input.tool_name, input.tool_input)
                      ? {
                          hookSpecificOutput: {
                            hookEventName: "PreToolUse" as const,
                            permissionDecision: "deny" as const,
                            permissionDecisionReason: "Path is outside the working directory.",
                          },
                        }
                      : {},
                ],
              },
            ],
          }
        : {}),
    },
    // Default: do NOT load on-disk config — isolates the injected artifact. workflowTask overrides.
    settingSources: opts.settingSources ?? [],
    env: subscriptionEnv(),
  };

  const textParts: string[] = [];
  const tools: string[] = [];
  const subagents: string[] = [];
  const skills: string[] = [];
  let resultText = "";
  let isError = false;
  let numTurns = 0;
  let toolCallCount = 0;
  // Resource metrics, read defensively off the result message (field names verified against the
  // installed SDK's types). On the subscription path total_cost_usd is meaningless, so we ignore
  // it and surface tokens only. Fall back to 0 whenever a field is absent — never throw.
  let durationMs = 0;
  let inputTokens = 0;
  let outputTokens = 0;
  let stoppedEarly = false;
  // Wall-clock fallback: on an early stop we break before the result message that carries
  // duration_ms/usage, so those stay 0. Stamp duration ourselves, and accumulate output tokens
  // off each assistant message, so an early-stopped case still reports meaningful metrics.
  const startedAt = Date.now();

  // The SDK throws on an error result (e.g. max-turns). We still want the partial output
  // and the tool/subagent trace we collected, so catch and fall through with isError=true.
  try {
    loop: for await (const msg of query({ prompt, options })) {
      if (msg.type === "assistant") {
        numTurns++;
        outputTokens += (msg.message as any).usage?.output_tokens ?? 0;
        for (const block of msg.message.content as any[]) {
          if (block.type === "text") textParts.push(block.text);
          else if (block.type === "tool_use") {
            tools.push(block.name);
            toolCallCount++;
            const input = block.input ?? {};
            if (SPAWN_TOOLS.has(block.name)) {
              const sub = input.subagent_type ?? input.agent_type ?? input.name;
              if (sub) subagents.push(sub);
            }
            if (block.name === "Read") {
              const fp = input.file_path ?? input.path;
              // Resolve symlinks so a read of CLAUDE.md counts as its AGENTS.md target.
              // A confined run's out-of-cwd read was denied by the hook — it never happened.
              if (fp && !(opts.confineToCwd && escapes("Read", input))) reads.push(existsSync(fp) ? realpathSync(fp) : fp);
            }
            if (block.name === "Skill") {
              const s = input.skill ?? input.command;
              if (s) skills.push(s);
            }
            // Evidence is in — break the loop before a heavy nested subagent runs to completion.
            // Breaking the async iterator triggers its return()/abort, tearing down the subprocess.
            if (
              opts.stopWhen?.({
                subagents: [...new Set(subagents)],
                filesRead: reads,
                skillsInvoked: [...new Set(skills)],
                toolsUsed: [...new Set(tools)],
              })
            ) {
              stoppedEarly = true;
              break loop;
            }
          }
        }
      } else if (msg.type === "result") {
        isError = msg.subtype !== "success";
        const m = msg as any;
        numTurns = m.num_turns ?? 0;
        durationMs = m.duration_ms ?? 0;
        inputTokens = m.usage?.input_tokens ?? 0;
        outputTokens = m.usage?.output_tokens ?? 0;
        if (m.result) resultText = m.result;
      }
    }
  } catch (err) {
    isError = true;
    if (!resultText && textParts.length === 0) {
      throw err; // nothing usable collected — surface the failure
    }
  }

  // Early stop never reached the result message, so fall back to the wall-clock duration.
  if (stoppedEarly && durationMs === 0) durationMs = Date.now() - startedAt;

  return {
    text: resultText || textParts.join("\n"),
    toolsUsed: [...new Set(tools)],
    subagents: [...new Set(subagents)],
    skillsInvoked: [...new Set(skills)],
    filesRead: reads,
    numTurns,
    isError,
    metrics: { durationMs, inputTokens, outputTokens, toolCallCount },
  };
}
