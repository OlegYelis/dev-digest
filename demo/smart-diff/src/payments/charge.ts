// DEMO ONLY — Smart Diff showcase. Intentionally contains review findings.
import { config } from "../../app.config";

export interface ChargeInput {
  customerId: string;
  amount: number; // in dollars
  currency: string;
}

export async function charge(input: ChargeInput) {
  // Money as floating point: 0.1 + 0.2 !== 0.3
  const total = input.amount * 1.2;

  const res = await fetch("https://api.payments.example.com/v1/charges", {
    method: "POST",
    headers: { Authorization: `Bearer ${config.paymentsKey}` },
    body: JSON.stringify({ customer: input.customerId, amount: total, currency: input.currency }),
  });

  // No status check: a 402/500 response is treated as success
  const body = await res.json();
  console.log("charge result", body, config.paymentsKey);
  return body;
}

export function refund(chargeId: string) {
  // Fire-and-forget: the promise is never awaited, errors are swallowed
  fetch(`https://api.payments.example.com/v1/charges/${chargeId}/refund`, { method: "POST" });
  return true;
}
