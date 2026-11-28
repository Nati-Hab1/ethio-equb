# Chapa payments (ETB Equbs)

**Purpose.** Let members without crypto wallets pay contributions in Ethiopian Birr through Chapa's hosted checkout
(telebirr, CBE Birr, M-Pesa, cards — whatever Chapa enables for the merchant), and record a contribution as paid
**only after the server verifies the payment with Chapa's API**.

Official docs used: [accept payments](https://developer.chapa.co/docs/accept-payments), [verify](https://developer.chapa.co/docs/verify-payments),
[webhooks](https://developer.chapa.co/integrations/webhooks), [testing](https://developer.chapa.co/test/testing-mobile) (read 2026-11-28).

| File | Responsibility |
|---|---|
| [client.ts](client.ts) | `chapaInitialize`, `chapaVerify` (Zod-validated responses; secret key server-only) |
| [service.ts](service.ts) | `initializeContributionPayment`, `verifyAndSettlePayment`, `evaluateChapaVerification` |
| [webhook.ts](webhook.ts) | `verifyChapaWebhook` — HMAC-SHA256, constant-time compare |
| [../../../app/api/payments/chapa/initialize/route.ts](../../../app/api/payments/chapa/initialize/route.ts) | `POST` start checkout (auth, rate limit 5/min) |
| [../../../app/api/payments/chapa/callback/route.ts](../../../app/api/payments/chapa/callback/route.ts) | `GET` Chapa callback → re-verify |
| [../../../app/api/payments/chapa/webhook/route.ts](../../../app/api/payments/chapa/webhook/route.ts) | `POST` webhook → signature check → re-verify |
| [../../../app/api/payments/chapa/verify/route.ts](../../../app/api/payments/chapa/verify/route.ts) | `POST` payer-initiated reconciliation ("Check status") |
| [checkout page.tsx](../../../app/%28app%29/contributions/[contributionId]/checkout/page.tsx) | Checkout page |
| [../../../app/(app)/payments/result/page.tsx](../../../app/%28app%29/payments/result/page.tsx) | Return page + receipt (re-verifies on load) |

## Flow

```mermaid
sequenceDiagram
  participant U as Member
  participant App as Equb server
  participant C as Chapa
  U->>App: POST initialize {contributionId}
  App->>App: owner? ETB? active? current round? unpaid?<br/>settle any earlier pending attempt first
  App->>App: insert payments(pending, tx_ref=eq-uuid, amount from DB)
  App->>C: POST /transaction/initialize (Bearer secret)
  C-->>App: checkout_url
  App-->>U: redirect to Chapa checkout
  U->>C: pay (telebirr / CBE Birr / card)
  par any of these triggers
    C->>App: GET callback ?trx_ref
    C->>App: POST webhook (x-chapa-signature)
    U->>App: return_url /payments/result?tx_ref
  end
  App->>C: GET /transaction/verify/:tx_ref
  C-->>App: status, amount, currency, tx_ref, reference
  App->>App: success only if status=success AND currency=ETB<br/>AND amount == expected AND tx_ref matches
  App->>App: tx: lock contribution → payment success → settle → round ready?
```

## Security and idempotency

- Redirect/callback parameters are **hints**; settlement always re-queries Chapa (as Chapa's docs instruct).
- Webhook: accepts `x-chapa-signature` = HMAC-SHA256(secret, payload) over the raw body (and Chapa's documented
  `JSON.stringify` form), or `chapa-signature` = HMAC-SHA256(secret, secret), per Chapa's docs. Note the latter does not
  bind the payload, which is acceptable only because a webhook merely *triggers* re-verification.
- Unique `tx_ref`; `pending → success` is a conditional update under a contribution row lock; partial unique index
  allows one successful payment per obligation. A second verified payment becomes `duplicate` (flagged for refund),
  never double-counted.
- Amount sent to Chapa comes from the stored obligation, never the client. Amounts compared as bigint minor units.
- No card or mobile-money credentials touch our servers (hosted checkout).
- Statuses: `pending`, `success`, `failed`, `cancelled`, `duplicate`. Failed attempts can be retried; a new checkout
  first reconciles earlier pending attempts so a lost redirect can't cause a double payment.

## ETB payouts

Chapa offers a Transfers API (`POST /v1/transfers`, test mode supported, requires merchant balance, approval and bank
details). It is **not implemented**. Payouts are recorded manually by the organizer with a reference and shown as
"Manual record — not verified" ([`recordManualEtbPayout`](../../equb/service.ts)). ETB funds are **not** held by the Solana program.

## Configuration

`CHAPA_SECRET_KEY` (test keys start with `CHASECK_TEST-`), `CHAPA_WEBHOOK_SECRET` (the secret hash you set in Chapa
dashboard → Settings → Webhooks), `NEXT_PUBLIC_APP_URL` (for callback/return URLs), webhook URL
`https://<host>/api/payments/chapa/webhook`. Test numbers: telebirr `0900123456`; test card Visa `4200 0000 0000 0000`, 12/34, CVV 123.

## Testing

- [tests/unit/security.test.ts](../../../../tests/unit/security.test.ts): webhook signatures, verify evaluation.
- [tests/integration/equb-lifecycle.test.ts](../../../../tests/integration/equb-lifecycle.test.ts): settlement with **mocked Chapa HTTP** — pending, mismatches, idempotent replays, duplicates, retries, round completion.
- E2E: forged webhook → 401.

![Checkout](../../../../docs/screenshots/payments/contribution-checkout.png)

## Status / limitations

- **Not yet tested against the real Chapa test API**: the configured key is rejected (`401 Invalid API Key`).
  Once a valid `CHASECK_TEST-…` key is set, follow [DEMO_GUIDE §ETB](../../../../docs/DEMO_GUIDE.md#secondary-demo-etb-via-chapa-test-mode).
- No automated ETB payouts; no refunds API integration (duplicates are flagged for manual handling).
- Real-money use needs Chapa merchant approval, a licensed custody arrangement and compliance review — see [SECURITY.md](../../../../docs/SECURITY.md).
