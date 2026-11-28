# Reviewer guide (for AI-assisted and human reviewers)

This page is a map. Every claim links to code, a test, or recorded evidence, and features that are not working or not
tested are marked as such. Start with the [recommended review order](#recommended-review-order).

## 1. Overview

**Equb** digitises the Ethiopian rotating savings group (ዕቁብ): N members contribute a fixed amount each round, one
member receives the pot each round, until all are paid. Two models:

- **Solana Equb**: an Anchor program holds contributions in a PDA-owned vault and enforces amount, order, eligibility
  and single payout. Deployed on **devnet**.
- **ETB Equb**: payments through Chapa, recorded only after server-side verification; payouts are recorded manually
  by the organizer and labelled unverified.

An AI assistant explains the user's own verified data through read-only tools.

## 2. Problem & 3. Ethiopian relevance

Organizer custody risk, disputes about order, manual ledgers, late payments. Built for Ethiopian practice and rails
(telebirr/CBE Birr via Chapa, Amharic, EAT timezone). Details: [HACKATHON_SUBMISSION.md](HACKATHON_SUBMISSION.md#problem).

## 4. Architecture

```mermaid
flowchart LR
  B[Browser + wallet] --> N[Next.js server<br/>Clerk-gated]
  N --> DB[(Neon Postgres)]
  N --> C[(Chapa)]
  N --> G[(Gemini)]
  B -- signs txs --> S[(Equb program<br/>Solana devnet)]
  N -- verifies & mirrors --> S
```
Full diagrams: [ARCHITECTURE.md](ARCHITECTURE.md).

## 5. Stack

Next.js 15 (App Router, TS) on the repo's Velzon/Tailwind template · Clerk · Neon + Drizzle (`pg`) · Anchor 1.2 / Rust ·
`@anchor-lang/core`, `@solana/web3.js` v1, SPL Token, wallet adapter · Chapa REST · Vercel AI SDK 7 + `@ai-sdk/google` ·
Vitest + PGlite · Playwright · Zod.

## 6. Repository navigation

```
anchor/programs/equb/src/lib.rs   Solana program (all rules)          anchor/tests/equb.test.ts  program tests
src/lib/equb/                     business logic, money, schedule     src/lib/db/schema.ts       data model
src/lib/solana/                   PDA/ix builders, wallet proof, sync src/lib/payments/chapa/    ETB payments
src/lib/ai/                       assistant, tools, summaries         src/lib/auth/              authn/authz
src/app/%28app%29/                    authenticated pages                 src/app/api/               route handlers
src/components/                   UI (Velzon-derived)                 tests/                     unit/integration/solana/e2e
scripts/                          token, funding, demo, seed          docs/                      all documentation + evidence
```

## 7. Feature → implementation map

| Feature | Implementation files | Tests | Documentation | Evidence | Status |
|---|---|---|---|---|---|
| Authentication | [middleware.ts](../src/middleware.ts), [session.ts](../src/lib/auth/session.ts), [sign-in](../src/app/sign-in/[[...sign-in]]/page.tsx) | [e2e](../tests/e2e/app.spec.ts) (redirect, 401s) | [auth README](../src/lib/auth/README.md) | [sign-in.png](screenshots/authentication/sign-in.png) | Implemented and tested |
| Per-Equb authorization / IDOR | [authorization.ts](../src/lib/auth/authorization.ts) | [equb-lifecycle](../tests/integration/equb-lifecycle.test.ts), e2e 404 | [auth README](../src/lib/auth/README.md) | TEST_REPORT | Implemented and tested |
| Equb creation (3-step, calculations) | [CreateEqubForm.tsx](../src/components/equb/CreateEqubForm.tsx), [actions.ts](../src/app/%28app%29/equbs/actions.ts), [service.ts](../src/lib/equb/service.ts) `createEqub` | integration + e2e | [equb README](../src/lib/equb/README.md) | [step 3](screenshots/equb-management/create-equb-step3-review.png) | Implemented and tested |
| Membership / join by code | `joinEtbEqub`, [join/[code]](../src/app/%28app%29/join/[code]/page.tsx), on-chain `join_equb` | integration, program, sync | equb README | [join](screenshots/equb-management/join-equb.png) | Implemented and tested |
| Payout order (pre-start) | `setEtbPayoutOrder`, `set_payout_order`, [PayoutOrderEditor](../src/components/equb/PayoutOrderEditor.tsx) | integration + program | equb README | [open equb](screenshots/equb-management/open-equb-invite-and-order.png) | Implemented and tested (Solana reorder UI not clicked in E2E) |
| Contribution tracking / round engine | `activateEqubRounds`, `settleContribution`, `recordPayoutAndAdvance` | integration, sync test | equb README | dashboard screenshot | Implemented and tested |
| Solana wallet integration | [SolanaProvider](../src/components/wallet/SolanaProvider.tsx), [useEqubProgram](../src/components/wallet/useEqubProgram.ts) | builders exercised in sync test & devnet demo | [solana README](../src/lib/solana/README.md) | — | Implemented; browser extension signing not automated |
| Wallet ownership proof | [wallet-verification.ts](../src/lib/solana/wallet-verification.ts), `/api/wallet/*` | [security.test.ts](../tests/unit/security.test.ts); real signatures in demo script | solana README | [wallet-verified.png](screenshots/solana/wallet-verified.png) | Implemented and tested |
| Smart contract initialization | `initialize_equb` in [lib.rs](../anchor/programs/equb/src/lib.rs) | program tests | [program README](../anchor/programs/equb/README.md) | devnet tx `2ButPxe8…` | Implemented, tested, deployed |
| On-chain escrow | vault PDA, `contribute` | program tests (balances, substitution) | program README | [demo evidence](evidence/solana-demo-devnet.json) | Implemented, tested, on devnet |
| On-chain contribution verification (server) | [sync.ts](../src/lib/solana/sync.ts) | [sync.test.ts](../tests/solana/sync.test.ts) (forged hint) | solana README | devnet drift `[]` | Implemented and tested |
| Payout authorization | `release_payout` | `RoundIncomplete`, `WrongRecipient`, `NotMember`, replay | program README | [Explorer payout](screenshots/solana/solana-explorer-payout-tx.png) | Implemented, tested, on devnet |
| Round progression / completion | `release_payout` (atomic advance), `recordPayoutAndAdvance` | program "runs every round", integration "full Equb" | program + equb READMEs | round 2 on devnet | Implemented and tested |
| Stalled-round refund | `claim_refund` | program (63 s real-clock test) | program README | anchor-test-output | Implemented and tested; UI action appears on the Equb page when a round is overdue (UI path not E2E-tested) |
| Chapa checkout | [client.ts](../src/lib/payments/chapa/client.ts), [service.ts](../src/lib/payments/chapa/service.ts), checkout page | integration (mocked HTTP) | [chapa README](../src/lib/payments/chapa/README.md) | [checkout.png](screenshots/payments/contribution-checkout.png) | Implemented; **blocked by invalid Chapa key** for live test |
| Chapa webhook verification | [webhook.ts](../src/lib/payments/chapa/webhook.ts), webhook route | unit + e2e (401) | chapa README | — | Implemented and tested (no real Chapa delivery yet) |
| ETB payouts | `recordManualEtbPayout` | integration | chapa README | — | Manual record (labelled unverified); automated transfers not implemented |
| AI assistant | [assistant.ts](../src/lib/ai/assistant.ts), [chat route](../src/app/api/ai/chat/route.ts), [AssistantChat](../src/components/ai/AssistantChat.tsx) | — | [ai README](../src/lib/ai/README.md) | [page](screenshots/ai-assistant/ai-assistant-page.png) | Implemented; **blocked: no Gemini key** |
| AI data access controls | [context.ts](../src/lib/ai/context.ts) | [ai-access.test.ts](../tests/integration/ai-access.test.ts) | ai README | — | Implemented and tested |
| AI summaries + fallback | [summary.ts](../src/lib/ai/summary.ts), [insights.ts](../src/lib/equb/insights.ts) | ai-access test | ai README | [summary card](screenshots/ai-assistant/equb-summary-card.png) | Rule-based fallback tested; AI phrasing untested |
| Database integrity | [schema.ts](../src/lib/db/schema.ts), [migration](../drizzle/0000_init.sql) | integration (constraints) | [db README](../src/lib/db/README.md) | migrations applied to Neon | Implemented and tested |
| Notifications / reminders | [notifications/service.ts](../src/lib/notifications/service.ts) | indirectly (integration) | [README](../src/lib/notifications/README.md) | [notifications.png](screenshots/dashboard/notifications.png) | Implemented; lazy reminders, no scheduler/email |
| Responsive design | layout components | screenshot run (390 px) | [components README](../src/components/README.md) | [mobile](screenshots/mobile/) | Implemented and visually checked |
| Rebranding (no Velzon) | layout, auth, landing, icon | e2e "no velzon" | README | screenshots | Implemented and tested |

## 8. Hackathon requirement → implementation

See the compliance matrix in [HACKATHON_SUBMISSION.md](HACKATHON_SUBMISSION.md#compliance-matrix-official-requirements).

## 9. Why Solana is essential

Without it, an ETB Equb still requires trusting whoever holds the money. The program removes that custodian for token
Equbs and makes every contribution and payout publicly checkable. The app treats the chain as authoritative and never
records a Solana payment it has not read from the chain itself.

## 10. Chapa · 11. AI

[Chapa README](../src/lib/payments/chapa/README.md) · [AI README](../src/lib/ai/README.md).

## 12. Security mechanisms

[SECURITY.md](SECURITY.md): trust boundaries, threat model with tests, admin privileges (upgrade authority), what's
needed before real money.

## 13. Reproduce

[DEMO_GUIDE.md](DEMO_GUIDE.md). Fastest offline verification:
```bash
npm install && npm test                 # 48 tests, no services needed
npm run test:program                    # 17 program tests (needs Anchor toolchain)
npm run test:solana                     # chain→server→DB (needs Solana CLI)
```

## 14. Test results

[TEST_REPORT.md](TEST_REPORT.md): 48/48 app, 17/17 program, 1/1 chain-sync, 9/9 browser E2E, build/lint/typecheck clean.

## 15. Evidence

[screenshots/README.md](screenshots/README.md) · [evidence/](evidence/) (JSON test reports, devnet signatures, deploy log, hackathon FAQ snapshot).

## 16. Known limitations

Chapa live test and Gemini responses blocked by credentials; browser-extension signing not automated; no background
indexer/scheduler; manual ETB payouts; in-memory rate limits; unaudited program; devnet only. Full list:
[TEST_REPORT](TEST_REPORT.md#not-tested--blocked-honest-list).

## Recommended review order

1. [README.md](../README.md) — what & why (2 min)
2. [anchor/programs/equb/src/lib.rs](../anchor/programs/equb/src/lib.rs) + its [README](../anchor/programs/equb/README.md) — the trust core
3. [anchor/tests/equb.test.ts](../anchor/tests/equb.test.ts) — each rule's negative tests
4. [src/lib/solana/sync.ts](../src/lib/solana/sync.ts) — how chain facts reach the DB safely
5. [src/lib/db/schema.ts](../src/lib/db/schema.ts) — constraints as invariants
6. [src/lib/equb/service.ts](../src/lib/equb/service.ts) — round engine
7. [src/lib/payments/chapa/service.ts](../src/lib/payments/chapa/service.ts) — verify-then-settle
8. [src/lib/ai/assistant.ts](../src/lib/ai/assistant.ts) + [context.ts](../src/lib/ai/context.ts) — AI boundaries
9. [docs/SECURITY.md](SECURITY.md) · 10. [docs/TEST_REPORT.md](TEST_REPORT.md) · 11. [screenshots](screenshots/README.md) · 12. [compliance matrix](HACKATHON_SUBMISSION.md#compliance-matrix-official-requirements)
