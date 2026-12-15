# Payments API (demo)

Create a charge:

```bash
curl -X POST https://api.payments.example.com/v1/charges \
  -H "Authorization: Bearer demo_secret_9f8a7b6c5d4e3f2a1b0c" \
  -d amount=10.50 -d currency=usd
```

Amounts are sent as decimal dollars (for example `10.50`).

Refunds are synchronous: `refund()` returns only after the money is back on the
card, so callers can rely on its `true` result.
