# Test report

All results below were produced by actually running the commands on **2026-11-28** on the development machine
(Ubuntu Linux, Node 24.22, Solana CLI/Agave 3.1.10 test validator, Anchor CLI 1.2.2, Rust stable, Chromium via Playwright 1.65).
Machine-readable outputs are in [`docs/evidence/`](evidence/). Nothing here is estimated.

## Summary

| Suite | Command | Environment | Result | Evidence |
|---|---|---|---|---|
| Unit + integration (app) | `npm test` | Node + in-memory PGlite (real Postgres engine, real migrations) | **48 / 48 passed** | [vitest-results.json](evidence/vitest-results.json) |
| Solana program | `npm run test:program` | `anchor test` → local `solana-test-validator` with the built program | **17 / 17 passed** | [anchor-test-output.txt](evidence/anchor-test-output.txt), [anchor-test-results.json](evidence/anchor-test-results.json) |
| Chain → server → DB | `npm run test:solana` | local validator + PGlite | **1 / 1 passed** (11 on-chain txs, many assertions) | [solana-sync-test-output.txt](evidence/solana-sync-test-output.txt) |
| Browser E2E | `npm run test:e2e -- --project=e2e` | Running app, **real Clerk dev instance**, **real Neon DB** | **9 / 9 passed** | [playwright-results.json](evidence/playwright-results.json) |
| Screenshots | `npm run screenshots` | Running app, real Clerk + Neon + **Solana devnet** | 10 / 10 capture tests passed | [screenshots/](screenshots/README.md) |
| Type check | `npm run typecheck` | — | 0 errors | — |
| Lint | `npm run lint` | ESLint (next/core-web-vitals + TS) | 0 errors, 0 warnings | — |
| Production build | `npm run build` | Next.js 15.5 | Success (all routes compiled) | see [Build](#production-build) |
| **Live deployment (Render)** | `E2E_BASE_URL=https://ethio-equb-aeqb.onrender.com npm run test:e2e -- --project=e2e` | https://ethio-equb-aeqb.onrender.com (Render free, Frankfurt) + Clerk + Neon | **9 / 9 passed** (2026-11-29) | [playwright-results.json](evidence/playwright-results.json) |
| Devnet deployment | `solana program deploy` | Solana devnet | Deployed | [devnet-deploy-output.txt](evidence/devnet-deploy-output.txt) |
| Devnet end-to-end demo | `npm run demo:solana` | Solana devnet + Neon | 12 real transactions, DB/chain drift = `[]` | [solana-demo-devnet.json](evidence/solana-demo-devnet.json) |

## Solana program tests

File: [`anchor/tests/equb.test.ts`](../anchor/tests/equb.test.ts) · Program: [`anchor/programs/equb/src/lib.rs`](../anchor/programs/equb/src/lib.rs)

| Test | Rule verified | Negative cases (error code asserted) |
|---|---|---|
| initializes with a PDA-owned vault | vault authority = Equb PDA, mint fixed, organizer member #1 | — |
| rejects invalid parameters | amount > 0, 2–20 members | `InvalidAmount`, `InvalidMemberCount` |
| registers members, prevents duplicate membership | one slot per wallet | `AlreadyMember` |
| cannot start before full | start precondition | `NotFull` |
| rejects joining a full group | capacity | `EqubFull` |
| only organizer sets payout order, permutation only | authorization + order integrity | `Unauthorized`, `InvalidPayoutOrder` (duplicate, outsider) |
| only organizer can start; rules freeze after start | rules locked | `Unauthorized`, `NotOpen` (reorder, join, restart) |
| rejects contributions from non-members | membership | `NotMember` |
| rejects contributions for the wrong round | round binding | `WrongRound` |
| rejects a token account of the wrong mint | mint validation | `WrongMint`, `ConstraintTokenMint` |
| rejects vault substitution | account substitution | `WrongVault` |
| exact amount into escrow, no double contribution | amount from state; once per round | `AlreadyContributed` |
| blocks payout before every member contributed | eligibility | `RoundIncomplete` |
| blocks payout to wrong recipient / by non-members | recipient cannot be substituted | `WrongRecipient`, `NotMember` |
| any member releases full pot exactly once | pot = 3 × amount to scheduled recipient; vault emptied; round advances | replay → `WrongRound` |
| runs every round to completion | each member paid exactly once; net balances checked | contribute after completion → `NotActive` |
| stalled round refunds (waits 63 s on validator clock) | refund only after deadline+grace; only to contributors; once; payout blocked after | `RefundNotAvailable`, `AlreadyRefunded`, `NothingToRefund`, `NotActive` |

## Chain → server → database integration

File: [`tests/solana/sync.test.ts`](../tests/solana/sync.test.ts) (runs via [`scripts/test-solana.sh`](../scripts/test-solana.sh)).
A 3-member Equb is created through the app service, then driven entirely by real program transactions; after each step
`syncEqubFromChain` ([`src/lib/solana/sync.ts`](../src/lib/solana/sync.ts)) mirrors state into Postgres. Asserted:

- `pending_chain → open` only after `initialize_equb` is confirmed and the on-chain config matches the DB row.
- **Forged hint rejected**: a real, successful SystemProgram transfer submitted as a "contribution" signature fails with *"does not belong to this Equb"*.
- Members and payout positions mirror the on-chain `members` vector.
- With 2/3 contributions the DB round stays `collecting`; after the 3rd it becomes `payout_ready`; vault holds 75 EQUSD.
- After `release_payout`, the recipient's token balance grew by exactly the pot, the DB payout row stores the signature, DB round = chain round, drift = `[]`.
- Re-syncing is idempotent (3 payments, 1 payout — no duplicates).

## App unit + integration tests (48)

| File | Count | What it covers |
|---|---|---|
| [tests/unit/money-schedule.test.ts](../tests/unit/money-schedule.test.ts) | 10 | exact bigint money parsing/formatting (no float drift), pot math, weekly/biweekly/monthly schedules incl. month-end clamping, grace-aware overdue |
| [tests/unit/security.test.ts](../tests/unit/security.test.ts) | 12 | Chapa webhook HMAC (valid, tampered, missing, wrong secret), Chapa verify evaluation (status/amount/currency/reference), ed25519 wallet proofs (wrong key, nonce swap, garbage), Zod validation, rate limiter |
| [tests/integration/equb-lifecycle.test.ts](../tests/integration/equb-lifecycle.test.ts) | 19 | create/join, duplicate & full-group rejection, DB currency/model constraint, IDOR (non-member → NOT_FOUND), organizer-only actions, payout order permutation + lock, start generates N rounds × N obligations, Chapa settlement (pending, amount mismatch, currency mismatch, idempotent replays, duplicate payment → `duplicate`, already-paid checkout refusal, future-round refusal), premature payout block, full ETB Equb to completion with currencies never mixed |
| [tests/integration/ai-access.test.ts](../tests/integration/ai-access.test.ts) | 7 | AI exposes only 5 read-only tools; non-member Equb id → "Equb not found."; list scoped to user; user text wrapped as untrusted, no emails leaked; only own signatures explainable; deterministic budget math; rule-based fallback labelled |

**Mocking disclosure:** in `equb-lifecycle.test.ts` the Chapa HTTP client (`src/lib/payments/chapa/client.ts`) is mocked.
Those tests prove *our* verification/idempotency logic, not Chapa's API.

## Browser E2E (Playwright, real services)

File: [tests/e2e/app.spec.ts](../tests/e2e/app.spec.ts). Signs in a real Clerk development-instance test user
(`@clerk/testing`, ticket strategy — no auth bypass in the app). Passed:

1. Landing page fully rebranded (`velzon` absent from HTML).
2. Signed-out `/dashboard` → Clerk sign-in.
3. `/api/ai/summary`, `/api/solana/sync`, `/api/payments/chapa/initialize`, `/api/wallet/challenge` → **401** without a session; Chapa webhook with a bad signature → **401**.
4. Every sidebar link renders a page with an `h1` (no broken navigation).
5. 3-step Create Equb flow computes the pot (3 × 750 = 2,250 ETB) and creates the Equb with an 8-char invite code.
6. Invalid amount (`12.345`) blocks progression.
7. Unknown invite code → "Invite not found"; random Equb UUID → HTTP 404.
8. AI summary card is labelled with its source.

**Bug found by E2E and fixed:** clicking *Continue* on step 2 submitted the form (React reused the DOM button whose
`type` flipped to `submit` mid-click), skipping the review step. Fixed with distinct keys in
[CreateEqubForm.tsx](../src/components/equb/CreateEqubForm.tsx).

## Devnet evidence

- Program `FFibFJ1gkF7Zpot6YvBuCYW1UyLXiSeTb3SZHp9s1sxM` — [Explorer](https://explorer.solana.com/address/FFibFJ1gkF7Zpot6YvBuCYW1UyLXiSeTb3SZHp9s1sxM?cluster=devnet), deploy tx `obyHF16J…Jof1` ([output](evidence/devnet-deploy-output.txt)).
- EQUSD demo mint `8aXjKCRRZfvjnXccGreLddyhZaG3e6Tu6QEgJgSADSiY` (6 decimals, devnet only).
- Demo Equb PDA `7xfYwe45ZQn7YJALsjYEP9YecawgPrnyZJdUfdcDzd7L`; 12 transactions listed with Explorer links in [solana-demo-devnet.json](evidence/solana-demo-devnet.json), e.g.
  - contribution: [`5adsq6YS…P3FAv`](https://explorer.solana.com/tx/5adsq6YS5SsBrH87b1A8UVL2TkZ3fnGV1o29nu1b5WWjno6ZzptvPvg4FxcefjKsHki9RrCPbLZj7kUjDa4P3FAv?cluster=devnet)
  - payout (100 EQUSD to round-1 recipient, triggered by another member): [`5Z9yt38f…5huYB`](https://explorer.solana.com/tx/5Z9yt38fgxFssW9FFef7wws3ncTteZHEq3d1r1CBkoqFveQNAhHrwijD6KdViubcQuN9QbddHM2AxWPKMMN5huYB?cluster=devnet) — screenshot: [solana-explorer-payout-tx.png](screenshots/solana/solana-explorer-payout-tx.png)
- Final sync: `{ status: active, onChain.currentRound: 2, members: 4, contributedMask: 10 (0b1010), drift: [] }`.
- During the first devnet run the public RPC returned HTTP 429; the sync layer now caches immutable transactions, throttles and retries (`withRpcRetry`), and the run was resumed with `--resume-equb`. All 12 signatures are real and confirmed.

## Render deployment

First Render deploy failed: the Blueprint set `NODE_OPTIONS=--max-old-space-size=384` as a service env var (meant for
the 512 MB runtime), and Render applies env vars to the build too, so `next build` hit a JS heap OOM (reproduced
locally from a clean clone). Fixed in `af8e2df`: the cap is now only on the start command and `NODE_OPTIONS` is cleared
for the build. Second deploy succeeded; landing 200, protected route → Clerk, APIs 401 unauthenticated, forged webhook
401, security headers present, and the full E2E suite passed against the live URL.

## Production build

`npm run build` (Next.js 15.5.20) compiled, linted and type-checked successfully; 26 routes (24 dynamic, icon + 404 static).
Middleware: 94.7 kB. Largest first-load: `/equbs/[equbId]` 259 kB (wallet adapter + Anchor client).

## Not tested / blocked (honest list)

| Area | Status | Reason |
|---|---|---|
| Real Chapa test checkout, real verify, real webhook delivery | **Blocked by credentials** | The configured `CHAPA_SECRET_KEY` is rejected by Chapa (`401 Invalid API Key`); it starts with `CHAPA_TEST_` while Chapa secret keys start with `CHASECK_TEST-`. Chapa logic is covered by mocked-HTTP integration tests only. |
| Gemini responses (chat + AI summaries) | **Blocked by credentials** | `GOOGLE_GENERATIVE_AI_API_KEY` is empty. The app shows the clearly labelled **rule-based** fallback; chat page shows "not configured". Tool authorization is tested without a model. |
| Browser wallet signing (Phantom/Solflare extension) | Implemented, **not automated** | Extensions can't be driven headlessly. The same instruction builders (`src/lib/solana/program.ts`) are exercised with keypairs in the devnet demo and the sync test; wallet message-signing verification is unit-tested. |
| Wallet verification UI flow end-to-end | Implemented, server path tested | `createWalletChallenge`/`verifyWalletChallenge` run for real in `scripts/solana-demo.ts` (devnet users verified by actual signatures). |
| Manual ETB payout UI | Tested via service tests | `recordManualEtbPayout` covered in integration tests; UI not clicked in E2E. |
| Load / concurrency beyond row locks | Not tested | Single-instance testing only. |
| Security audit of the program | Not done | Hackathon prototype; see [SECURITY.md](SECURITY.md). |
