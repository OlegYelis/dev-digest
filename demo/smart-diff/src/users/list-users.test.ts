// DEMO ONLY — Smart Diff showcase. Intentionally contains review findings.
import { describe, expect, it } from "vitest";
import { listUsers } from "./list-users";

describe("listUsers", () => {
  it("returns users with posts", async () => {
    const db = { query: async () => [{ id: 1, name: "Ann" }] };
    const users = await listUsers(db, "Ann");
    // Sleeps instead of awaiting the real condition — flaky and slow
    await new Promise((r) => setTimeout(r, 2000));
    expect(users.length).toBeGreaterThan(0);
  });
});
