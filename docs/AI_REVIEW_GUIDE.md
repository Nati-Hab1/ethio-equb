# Reviewer guide (for AI-assisted and human reviewers)

This page is a map. Every claim links to code, a test, or recorded evidence, and anything not working or not tested is
marked as such. Start with the [recommended review order](#recommended-review-order).

## 1. Overview

**Equb** digitises the Ethiopian rotating savings group (ዕቁብ): N members contribute a fixed amount each round, one
member receives the pot each round, until all are paid. Every Equb settles on **Solana**: an Anchor program holds
contributions in a PDA-owned vault and enforces amount, order, eligibility and single payout. It is deployed on
**devnet** and the app is live at <https://ethio-equb-aeqb.onrender.com>.

An AI assistant (Google Gemini) explains the user's own verified data through read-only tools, in English or Amharic.

*Scope change, 2026-11-29:* an ETB/Chapa payment model was removed because the Chapa API could not be used with the
available credentials. Its data was deleted and the schema narrowed by migrations
[`0001`](../drizzle/0001_remove_etb_data.sql) and [`0002`](../drizzle/0002_narrow_schema_solana_only.sql).

## 2. Problem & 3. Ethiopian relevance

Organizer custody risk, disputes about order, manual ledgers, late payments. Built around Ethiopian practice (fixed
order, organizer role, weekly/monthly rounds, grace periods), Amharic support and Addis Ababa time. Details:
[HACKATHON_SUBMISSION.md](HACKATHON_SUBMISSION.md#problem).

## 4. Architecture

```mermaid
flowchart LR
  B[Browser + wallet] --> N[Next.js server<br/>Clerk-gated]
  N --> DB[(Neon Postgres)]
  N --> G[(Gemini)]
  B -- signs txs --> S[(Equb program<br/>Solana devnet)]
  N -- verifies & mirrors --> S
```
Full diagrams: [ARCHITECTURE.md](ARCHITECTURE.md).

## 5. Stack

Next.js 15 (App Router, TS) on the repo's Velzon/Tailwind template · Clerk · Neon + Drizzle (`pg`) · Anchor 1.2 / Rust ·
`@anchor-lang/core`, `@solana/web3.js` v1, SPL Token, wallet adapter · Vercel AI SDK 7 + `@ai-sdk/google` ·
Vitest + PGlite · Playwright · Zod · Render.

## 6. Repository navigation

```
anchor/programs/equb/src/lib.rs   Solana program (all rules)          anchor/tests/equb.test.ts  program tests
src/lib/equb/                     round engine, money, schedule       src/lib/db/schema.ts       data model
src/lib/solana/                   PDA/ix builders, wallet proof, sync src/lib/ai/                assistant, tools, models
src/lib/auth/                     authn/authz                         src/app/(app)/             authenticated pages
src/app/api/                      route handlers                      src/components/            UI (Velzon-derived)
tests/                            unit/integration/solana/e2e         scripts/                   token, funding, demo
docs/                             documentation + evidence + screenshots
```

## 7. Feature → implementation map

| Feature | Implementation files | Tests | Documentation | Evidence | Status |
|---|---|---|---|---|---|
| Authentication | [middleware.ts](../src/middleware.ts), [session.ts](../src/lib/auth/session.ts), [sign-in](../src/app/sign-in/[[...sign-in]]/page.tsx) | [e2e](../tests/e2e/app.spec.ts) (redirect, 401s) | [auth README](../src/lib/auth/README.md) | [sign-in.png](screenshots/authentication/sign-in.png) | Implemented and tested |
| Per-Equb authorization / IDOR | [authorization.ts](../src/lib/auth/authorization.ts) | [equb-lifecycle](../tests/integration/equb-lifecycle.test.ts), e2e 404 | [auth README](../src/lib/auth/README.md) | TEST_REPORT | Implemented and tested |
| Equb creation (3-step, calculations) | [CreateEqubForm.tsx](../src/components/equb/CreateEqubForm.tsx), [actions.ts](../src/app/%28app%29/equbs/actions.ts), [service.ts](../src/lib/equb/service.ts) `createEqub` | integration + e2e | [equb README](../src/lib/equb/README.md) | [step 3](screenshots/equb-management/create-equb-step3-review.png) | Implemented and tested |
| Membership / join by code | on-chain `join_equb`, [join/[code]](../src/app/%28app%29/join/[code]/page.tsx), sync | program, sync test | equb README | [join](screenshots/equb-management/join-equb.png) | Implemented and tested; used in the browser by the project owner |
| Payout order (pre-start) | `set_payout_order`, [PayoutOrderEditor](../src/components/equb/PayoutOrderEditor.tsx) | program | program README | — | Implemented and tested (program); reorder UI not E2E-automated |
| Round engine (contributions, payout, completion) | `activateEqubRounds`, `settleContribution`, `recordPayoutAndAdvance` | integration (13), sync test | equb README | dashboard screenshot | Implemented and tested |
| Solana wallet integration | [SolanaProvider](../src/components/wallet/SolanaProvider.tsx), [useEqubProgram](../src/components/wallet/useEqubProgram.ts) | builders exercised in sync test & devnet demo | [solana README](../src/lib/solana/README.md) | completed "112 Equb" by the owner | Implemented; extension signing used manually, not automatable |
| Wallet ownership proof + balances | [wallet-verification.ts](../src/lib/solana/wallet-verification.ts), `/api/wallet/*`, [WalletBalances](../src/components/wallet/WalletBalances.tsx) | [security.test.ts](../tests/unit/security.test.ts); E2E real signed nonce | solana README | [wallet-verified.png](screenshots/solana/wallet-verified.png) | Implemented and tested |
| Smart contract initialization | `initialize_equb` in [lib.rs](../anchor/programs/equb/src/lib.rs) | program tests | [program README](../anchor/programs/equb/README.md) | devnet tx `2ButPxe8…` | Implemented, tested, deployed |
| On-chain escrow | vault PDA, `contribute` | program tests (balances, substitution) | program README | [demo evidence](evidence/solana-demo-devnet.json) | Implemented, tested, on devnet |
| On-chain contribution verification (server) | [sync.ts](../src/lib/solana/sync.ts) | [sync.test.ts](../tests/solana/sync.test.ts) (forged hint) | solana README | devnet drift `[]` | Implemented and tested |
| Payout authorization | `release_payout` | `RoundIncomplete`, `WrongRecipient`, `NotMember`, replay | program README | [Explorer payout](screenshots/solana/solana-explorer-payout-tx.png) | Implemented, tested, on devnet |
| Stalled-round refund | `claim_refund`; UI action when a round is overdue | program (63 s real-clock test) | program README | anchor-test-output | Implemented and tested (program); UI path not E2E-tested |
| AI assistant (chat) | [assistant.ts](../src/lib/ai/assistant.ts), [chat route](../src/app/api/ai/chat/route.ts), [AssistantChat](../src/components/ai/AssistantChat.tsx) | e2e "AI assistant answers… (real Gemini)" | [ai README](../src/lib/ai/README.md) | [EN](screenshots/ai-assistant/ai-chat-english.png), [AM](screenshots/ai-assistant/ai-chat-amharic.png) | Implemented and tested with real Gemini |
| AI model fallback (quota) | [model.ts](../src/lib/ai/model.ts) | exercised for real (primary quota exhausted → lite answered) | ai README | server log line in TEST_REPORT | Implemented and verified |
| AI data access controls | [context.ts](../src/lib/ai/context.ts) | [ai-access.test.ts](../tests/integration/ai-access.test.ts) | ai README | — | Implemented and tested |
| AI summaries + fallback | [summary.ts](../src/lib/ai/summary.ts), [insights.ts](../src/lib/equb/insights.ts) | ai-access test, e2e | ai README | [summary](screenshots/ai-assistant/dashboard-summary.png) | Implemented and tested |
| Database integrity | [schema.ts](../src/lib/db/schema.ts), [migrations](../drizzle/) | integration (constraints) | [db README](../src/lib/db/README.md) | migrations applied to Neon | Implemented and tested |
| Notifications / reminders | [notifications/service.ts](../src/lib/notifications/service.ts) | integration (idempotency) | [README](../src/lib/notifications/README.md) | [notifications.png](screenshots/dashboard/notifications.png) | Implemented; lazy reminders, no scheduler/email |
| Responsive design | layout components | screenshot run (390 px) | [components README](../src/components/README.md) | [mobile](screenshots/mobile/) | Implemented and visually checked |
| Rebranding (no Velzon) | layout, auth, landing, icon | e2e "no velzon" | README | screenshots | Implemented and tested |
| Deployment | [render.yaml](../render.yaml) | E2E suite against the live URL | [DEMO_GUIDE](DEMO_GUIDE.md#deploying-to-render-current-deployment) | TEST_REPORT | Live on Render |

## 8. Hackathon requirement → implementation

See the compliance matrix in [HACKATHON_SUBMISSION.md](HACKATHON_SUBMISSION.md#compliance-matrix-official-requirements).

## 9. Why Solana is essential

Without it, an Equb still requires trusting whoever holds the money. The program removes that custodian and makes every
contribution and payout publicly checkable. The app treats the chain as authoritative and never records a payment it
has not read from the chain itself.

## 10. AI

[AI README](../src/lib/ai/README.md): read-only tools bound to the signed-in user, deterministic facts, Gemini
`gemini-3.5-flash` with automatic fallback to `gemini-3.5-flash-lite`, cached summaries, safe Markdown rendering.

## 11. Security mechanisms

[SECURITY.md](SECURITY.md): trust boundaries, threat model with tests, admin privileges (upgrade authority), what's
needed before real money.

## 12. Reproduce

[DEMO_GUIDE.md](DEMO_GUIDE.md). Fastest offline verification:
```bash
npm install && npm test                 # unit + integration, no services needed
npm run test:program                    # 17 program tests (needs Anchor toolchain)
npm run test:solana                     # chain→server→DB (needs Solana CLI)
```

## 13. Test results

[TEST_REPORT.md](TEST_REPORT.md).

## 14. Evidence

[screenshots/README.md](screenshots/README.md) · [evidence/](evidence/) (JSON test reports, devnet signatures, deploy log, hackathon FAQ snapshot).

## 15. Known limitations

Browser-extension signing can't be automated (verified manually); no background indexer/scheduler; Gemini free-tier
quotas are small (fallbacks exist); in-memory rate limits and caches; unaudited program; devnet only. Full list:
[TEST_REPORT](TEST_REPORT.md#not-tested--known-limits).

## Recommended review order

1. [README.md](../README.md) — what & why (2 min)
2. [anchor/programs/equb/src/lib.rs](../anchor/programs/equb/src/lib.rs) + its [README](../anchor/programs/equb/README.md) — the trust core
3. [anchor/tests/equb.test.ts](../anchor/tests/equb.test.ts) — each rule's negative tests
4. [src/lib/solana/sync.ts](../src/lib/solana/sync.ts) — how chain facts reach the DB safely
5. [src/lib/db/schema.ts](../src/lib/db/schema.ts) — constraints as invariants
6. [src/lib/equb/service.ts](../src/lib/equb/service.ts) — round engine
7. [src/lib/ai/assistant.ts](../src/lib/ai/assistant.ts) + [context.ts](../src/lib/ai/context.ts) + [model.ts](../src/lib/ai/model.ts) — AI boundaries and fallback
8. [docs/SECURITY.md](SECURITY.md) · 9. [docs/TEST_REPORT.md](TEST_REPORT.md) · 10. [screenshots](screenshots/README.md) · 11. [compliance matrix](HACKATHON_SUBMISSION.md#compliance-matrix-official-requirements)
