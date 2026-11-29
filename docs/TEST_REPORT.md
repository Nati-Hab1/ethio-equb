# Test report

All results below come from actually running the commands. Latest full run: **2026-11-29**, after the Solana-only
change. Machine: Ubuntu Linux, Node 24.22, Solana CLI/Agave 3.1.10 test validator, Anchor CLI 1.2.2, Rust stable,
Chromium via Playwright 1.65. Machine-readable outputs are in [`docs/evidence/`](evidence/). Nothing here is estimated.

## Summary

| Suite | Command | Environment | Result | Evidence |
|---|---|---|---|---|
| Unit + integration (app) | `npm test` | Node + in-memory PGlite (real Postgres engine, production migrations 0000–0002) | **37 / 37 passed** | [vitest-results.json](evidence/vitest-results.json) |
| Solana program | `npm run test:program` | `anchor test` → local `solana-test-validator` with the built program | **17 / 17 passed** | [anchor-test-output.txt](evidence/anchor-test-output.txt), [anchor-test-results.json](evidence/anchor-test-results.json) |
| Chain → server → DB | `npm run test:solana` | local validator + PGlite | **1 / 1 passed** (11 on-chain txs, many assertions) | [solana-sync-test-results.json](evidence/solana-sync-test-results.json) |
| Browser E2E — **live site** | `E2E_BASE_URL=https://ethio-equb-aeqb.onrender.com npx playwright test --project=e2e` | Render deployment + Clerk dev instance + Neon + Solana devnet + **real Gemini** | **10 / 10 passed** (+ setup) | [playwright-results.json](evidence/playwright-results.json) |
| Screenshots | `npm run screenshots` | Running app, real Clerk + Neon + devnet + Gemini | 9 / 9 capture tests passed | [screenshots/](screenshots/README.md) |
| Type check / lint | `npm run typecheck` / `npm run lint` | — | 0 errors / 0 warnings | — |
| Production build | `npm run build` | Next.js 15.5 | Success | — |
| Devnet deployment | `solana program deploy` | Solana devnet | Deployed | [devnet-deploy-output.txt](evidence/devnet-deploy-output.txt) |
| Devnet end-to-end demo | `npm run demo:solana` | Solana devnet + Neon | 12 real transactions, DB/chain drift = `[]` | [solana-demo-devnet.json](evidence/solana-demo-devnet.json) |
| Manual browser run | Phantom wallets, live site | project owner | a full Equb ("112 Equb") completed end to end | DB record (status `completed`) |

## Solana program tests

File: [`anchor/tests/equb.test.ts`](../anchor/tests/equb.test.ts) · Program: [`anchor/programs/equb/src/lib.rs`](../anchor/programs/equb/src/lib.rs)

| Test | Rule verified | Negative cases (error code asserted) |
|---|---|---|
| initializes with a PDA-owned vault | vault authority = Equb PDA, mint fixed, organizer member #1 | — |
| rejects invalid parameters | amount > 0, 2–20 members | `InvalidAmount`, `InvalidMemberCount` |
| registers members, prevents duplicate membership | one slot per wallet | `AlreadyMember` |
| cannot start before full | start precondition | `NotFull` |
| rejects joining a full group | capacity | `EqubFull` |
| only organizer sets payout order, permutation only | authorization + order integrity | `Unauthorized`, `InvalidPayoutOrder` |
| only organizer can start; rules freeze after start | rules locked | `Unauthorized`, `NotOpen` |
| rejects contributions from non-members | membership | `NotMember` |
| rejects contributions for the wrong round | round binding | `WrongRound` |
| rejects a token account of the wrong mint | mint validation | `WrongMint`, `ConstraintTokenMint` |
| rejects vault substitution | account substitution | `WrongVault` |
| exact amount into escrow, no double contribution | amount from state; once per round | `AlreadyContributed` |
| blocks payout before every member contributed | eligibility | `RoundIncomplete` |
| blocks payout to wrong recipient / by non-members | recipient cannot be substituted | `WrongRecipient`, `NotMember` |
| any member releases full pot exactly once | pot to scheduled recipient; vault emptied; round advances | replay → `WrongRound` |
| runs every round to completion | each member paid exactly once; net balances checked | after completion → `NotActive` |
| stalled round refunds (63 s on the validator clock) | refund only after deadline+grace; only contributors; once; payout blocked after | `RefundNotAvailable`, `AlreadyRefunded`, `NothingToRefund`, `NotActive` |

## Chain → server → database integration

File: [`tests/solana/sync.test.ts`](../tests/solana/sync.test.ts). A 3-member Equb is created through the app service,
then driven entirely by real program transactions; after each step `syncEqubFromChain`
([`src/lib/solana/sync.ts`](../src/lib/solana/sync.ts)) mirrors state into Postgres. Asserted: `pending_chain → open`
only after a confirmed `initialize_equb` whose config matches the DB row; a **forged hint** (a real but unrelated
transaction) is rejected; members and payout order mirror the chain; the round stays `collecting` at 2/3 and becomes
`payout_ready` at 3/3; the vault holds the pot; after `release_payout` the recipient's balance grows by exactly the pot,
the payout row stores the signature, DB round = chain round, drift = `[]`; re-sync is idempotent.

## App unit + integration tests (37)

| File | Count | What it covers |
|---|---|---|
| [tests/unit/money-schedule.test.ts](../tests/unit/money-schedule.test.ts) | 10 | exact bigint money (no float drift), pot math, weekly/biweekly/monthly schedules incl. month-end clamping, grace-aware overdue |
| [tests/unit/security.test.ts](../tests/unit/security.test.ts) | 7 | ed25519 wallet proofs (valid, wrong key, nonce swap, garbage), Zod validation (amount precision/range, members, frequency), invite codes, rate limiter |
| [tests/integration/equb-lifecycle.test.ts](../tests/integration/equb-lifecycle.test.ts) | 13 | Solana-only creation (seed, mint, pending_chain, wallet required), DB constraints (`equbs_solana_only`, duplicate membership), IDOR (non-member → NOT_FOUND), roles, invite preview; round engine: N rounds × N obligations, idempotent settlement, future-round refusal, premature payout blocked, single payout + advance, full completion, idempotent notifications |
| [tests/integration/ai-access.test.ts](../tests/integration/ai-access.test.ts) | 7 | AI exposes only 5 read-only tools; non-member Equb id → "Equb not found."; list scoped to user; user text wrapped as untrusted, no emails leaked; only own signatures explainable; deterministic budget math; rule-based fallback labelled |

No mocks are used in these suites.

## Browser E2E (live site, real services)

File: [tests/e2e/app.spec.ts](../tests/e2e/app.spec.ts). Signs in real Clerk development-instance test users
(`@clerk/testing`, ticket strategy — no auth bypass in the app). Passed against https://ethio-equb-aeqb.onrender.com:

1. Landing page fully rebranded (`velzon` absent from HTML).
2. Signed-out `/dashboard` → Clerk sign-in.
3. `/api/ai/summary`, `/api/ai/chat`, `/api/solana/sync`, `/api/wallet/challenge`, `/api/wallet/verify` → **401** without a session; the removed Chapa webhook route → **404**.
4. Every sidebar link renders a page with an `h1` (no broken navigation).
5. Wallet ownership verified through the real API with a real ed25519 signature over the server nonce; Settings shows the verified wallet and balances.
6. 3-step Create Equb (25 EQUSD × 3 → pot 75 EQUSD) creates a Solana Equb that awaits `initialize_equb`.
7. Invalid amount (`12.3456789`, too many decimals) blocks progression; a valid amount re-enables it.
8. Unknown invite code → "Invite not found"; random Equb UUID → HTTP 404.
9. AI summary card is labelled with its source.
10. **AI chat answers via `/api/ai/chat` with real Gemini**, using the read-only `list_my_equbs` tool.

Bugs found by E2E and fixed: (a) clicking *Continue* on step 2 submitted the form, skipping review — fixed with distinct
button keys; (b) the chat UI posted to `/api/chat` (AI SDK default) instead of `/api/ai/chat`, so every chat request
404'd — fixed with `DefaultChatTransport`; (c) after removing the ETB model, the dashboard crashed on leftover ETB rows —
caught before deploy; fixed by splitting the migration (data first, schema after deploy).

## AI verification (2026-11-29)

- `gemini-2.5-flash` and `gemini-2.5-flash-lite` return **404 "no longer available to new users"**; `gemini-3.5-flash`
  and `gemini-3.5-flash-lite` work, both with tool calling.
- The free tier allows only ~20 requests/day for `gemini-3.5-flash`; testing exhausted it. With the primary out of
  quota, the server logged `[ai] primary model failed (You exceeded your current quota…); using gemini-3.5-flash-lite`
  and the answer still arrived — the fallback works in practice.
- Screenshots of real answers (English and Amharic) with tool use: [screenshots/ai-assistant](screenshots/README.md#ai-assistant-real-gemini-output).

## Database migrations (Neon)

`0000_init` (2026-11-28); `0001_remove_etb_data` and `0002_narrow_schema_solana_only` (2026-11-29). Both were rehearsed
on PGlite with representative data first (ETB rows removed, Solana rows and still-referenced users kept, constraints
enforced). On Neon: `0001` removed 6 ETB Equbs, 3 seeded payments and the ETB demo users while the old code was still
live; after the new code was live, `0002` narrowed enums (`payment_model=solana_spl`, `currency=EQUSD`, …), dropped the
Chapa-only columns and added `equbs_solana_only`. Solana Equbs ("Bole Devnet Circle", "112 Equb") were untouched.

## Devnet evidence

- Program `FFibFJ1gkF7Zpot6YvBuCYW1UyLXiSeTb3SZHp9s1sxM` — [Explorer](https://explorer.solana.com/address/FFibFJ1gkF7Zpot6YvBuCYW1UyLXiSeTb3SZHp9s1sxM?cluster=devnet).
- EQUSD demo mint `8aXjKCRRZfvjnXccGreLddyhZaG3e6Tu6QEgJgSADSiY` (6 decimals, devnet only).
- Demo Equb PDA `7xfYwe45ZQn7YJALsjYEP9YecawgPrnyZJdUfdcDzd7L`; 12 transactions in [solana-demo-devnet.json](evidence/solana-demo-devnet.json), e.g. payout
  [`5Z9yt38f…5huYB`](https://explorer.solana.com/tx/5Z9yt38fgxFssW9FFef7wws3ncTteZHEq3d1r1CBkoqFveQNAhHrwijD6KdViubcQuN9QbddHM2AxWPKMMN5huYB?cluster=devnet) ([screenshot](screenshots/solana/solana-explorer-payout-tx.png)).

## Render deployment

The first deploy failed because a `NODE_OPTIONS` heap cap set as a service env var also applied to the build (OOM);
fixed in `af8e2df` (cap on the start command only). The Solana-only deploy (`ba49b5a`) went live on 2026-11-29 and the
full E2E suite passed against it.

## Not tested / known limits

| Area | Status | Reason |
|---|---|---|
| Browser wallet signing (Phantom/Solflare extension) | Used manually by the project owner; **not automated** | Extensions can't be driven headlessly; the same instruction builders are exercised with keypairs in the devnet demo and sync test. |
| Payout-order reorder and stalled-round refund **UI paths** | Not E2E-tested | Program behaviour is fully tested; UI buttons not clicked in automation. |
| AI availability | Depends on Gemini free-tier quota | Fallback model + labelled rule-based summaries; chat shows a clear message when both are exhausted. |
| Load / concurrency beyond row locks | Not tested | Single-instance testing only. |
| Security audit of the program | Not done | Hackathon prototype; see [SECURITY.md](SECURITY.md). |
