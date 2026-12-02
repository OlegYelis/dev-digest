// DEMO ONLY — Smart Diff showcase. Intentionally contains review findings.
import { describe, it } from "vitest";
import { charge } from "./charge";

describe("charge", () => {
  it("charges the customer", async () => {
    // Hits the real payments API and asserts nothing
    await charge({ customerId: "cus_123", amount: 10, currency: "usd" });
  });

  it.skip("rejects a declined card", async () => {
    // Skipped: the failure path is never tested
  });
});
