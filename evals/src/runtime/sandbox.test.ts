import { describe, it, expect, vi } from "vitest";

/** S5 (plans/18-security-fixes.md) — the model under test runs read-only and without secrets. */

const captured: { options?: Record<string, unknown> } = {};
vi.mock("@anthropic-ai/claude-agent-sdk", () => ({
  query: ({ options }: { options: Record<string, unknown> }) => {
    captured.options = options;
    return (async function* () {
      yield { type: "result", subtype: "success", result: "ok", num_turns: 1, duration_ms: 1, usage: {} };
    })();
  },
}));

describe("runClaude sandbox options", () => {
  it("never uses bypassPermissions and always disallows mutating tools", async () => {
    const { runClaude } = await import("./run-claude.js");
    await runClaude("hi", { allowedTools: ["Read"] });
    expect(captured.options?.permissionMode).toBe("dontAsk");
    expect(captured.options?.disallowedTools).toEqual(
      expect.arrayContaining(["Bash", "Write", "Edit", "NotebookEdit"]),
    );
    expect(captured.options?.allowedTools).toEqual(["Read"]);
  });
});

describe("confineToCwd", () => {
  it("denies Read/Grep/Glob outside the cwd and allows paths inside it", async () => {
    const { runClaude } = await import("./run-claude.js");
    await runClaude("hi", { allowedTools: ["Read"], cwd: "/tmp", confineToCwd: true });
    const hook = (captured.options?.hooks as any).PreToolUse[0].hooks[0];
    const decide = async (tool_name: string, tool_input: unknown) =>
      (await hook({ tool_name, tool_input }))?.hookSpecificOutput?.permissionDecision;
    // An absolute path into another tree is denied for each read-only tool.
    expect(await decide("Read", { file_path: "/etc/hostname" })).toBe("deny");
    expect(await decide("Grep", { pattern: "x", path: "/etc" })).toBe("deny");
    expect(await decide("Glob", { pattern: "/etc/**/*.md" })).toBe("deny");
    expect(await decide("Glob", { pattern: "../../x/**" })).toBe("deny");
    expect(await decide("Glob", { pattern: "../**", path: "/tmp" })).toBe("deny");
    // Relative paths and paths under the cwd are allowed (no decision).
    expect(await decide("Read", { file_path: "notes.md" })).toBeUndefined();
    expect(await decide("Glob", { pattern: "**/*.md" })).toBeUndefined();
  });

  it("adds no PreToolUse hook when confinement is off", async () => {
    const { runClaude } = await import("./run-claude.js");
    await runClaude("hi", { allowedTools: ["Read"] });
    // The default run denies nothing — only the InstructionsLoaded tracker is registered.
    expect((captured.options?.hooks as any).PreToolUse).toBeUndefined();
  });
});

describe("nested CLAUDE.md loads", () => {
  it("counts a nested_traversal instructions load as a read, but not session_start", async () => {
    vi.resetModules();
    const sdk = await import("@anthropic-ai/claude-agent-sdk");
    const { runClaude } = await import("./run-claude.js");
    // Fire the hook from inside the fake session, before the result message.
    vi.spyOn(sdk, "query").mockImplementation((({ options }: any) =>
      (async function* () {
        const hook = options.hooks.InstructionsLoaded[0].hooks[0];
        await hook({ load_reason: "nested_traversal", file_path: "/repo/server/CLAUDE.md" });
        await hook({ load_reason: "session_start", file_path: "/repo/CLAUDE.md" });
        yield { type: "result", subtype: "success", result: "ok", num_turns: 1, duration_ms: 1, usage: {} };
      })()) as any);
    const result = await runClaude("hi", { allowedTools: ["Read"] });
    // Only the lazily loaded package CLAUDE.md is a read; the root one loads for every session.
    expect(result.filesRead).toEqual(["/repo/server/CLAUDE.md"]);
  });
});

describe("scrubSecrets", () => {
  it("drops credentials but keeps the SDK's own auth and ordinary vars", async () => {
    const { scrubSecrets } = await import("./env.js");
    const env = scrubSecrets({
      PATH: "/bin",
      HOME: "/home/x",
      OPENROUTER_API_KEY: "sk-or",
      GITHUB_TOKEN: "ghp",
      OPENAI_API_KEY: "sk",
      DB_PASSWORD: "pw",
      CLAUDE_CODE_OAUTH_TOKEN: "oauth",
      ANTHROPIC_API_KEY: "ak",
    });
    expect(env).toEqual({
      PATH: "/bin",
      HOME: "/home/x",
      CLAUDE_CODE_OAUTH_TOKEN: "oauth",
      ANTHROPIC_API_KEY: "ak",
    });
  });
});
