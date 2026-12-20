// DEMO ONLY — Smart Diff showcase. Intentionally contains review findings.
// The key below is a fake placeholder, not a real credential.
export const config = {
  port: Number(process.env.PORT ?? 3000),
  // Hardcoded secret instead of process.env.PAYMENTS_KEY
  paymentsKey: "demo_secret_9f8a7b6c5d4e3f2a1b0c",
  // Any origin may call the API with credentials
  cors: { origin: "*", credentials: true },
  debug: true,
};
