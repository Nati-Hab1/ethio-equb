<p align="center"><img src="public/brand/equb-mark.svg" width="72" alt="Equb logo"></p>

# Equb

**Equb brings Ethiopia's traditional rotating savings system into the digital age through transparent Solana-based
escrow, accessible local payments, and AI-powered financial assistance.**

> 🔎 **Reviewers start here → [docs/AI_REVIEW_GUIDE.md](docs/AI_REVIEW_GUIDE.md)** (feature → code → test → evidence map)
> · [Hackathon submission](docs/HACKATHON_SUBMISSION.md) · [Test report](docs/TEST_REPORT.md) · [Screenshots](docs/screenshots/README.md)

| | |
|---|---|
| Solana program (devnet) | [`FFibFJ1gkF7Zpot6YvBuCYW1UyLXiSeTb3SZHp9s1sxM`](https://explorer.solana.com/address/FFibFJ1gkF7Zpot6YvBuCYW1UyLXiSeTb3SZHp9s1sxM?cluster=devnet) |
| Example payout tx (devnet) | [`5Z9yt38f…5huYB`](https://explorer.solana.com/tx/5Z9yt38fgxFssW9FFef7wws3ncTteZHEq3d1r1CBkoqFveQNAhHrwijD6KdViubcQuN9QbddHM2AxWPKMMN5huYB?cluster=devnet) — all 12 demo txs in [evidence](docs/evidence/solana-demo-devnet.json) |
| Live app | [ethio-equb-aeqb.onrender.com](https://ethio-equb-aeqb.onrender.com) (Render free tier — first load may take ~50 s) · Blueprint in [`render.yaml`](render.yaml), steps in [DEMO_GUIDE](docs/DEMO_GUIDE.md#deploying-to-render) |
| Status | Hackathon prototype · Solana devnet · Chapa test mode · **no real money** |

![Dashboard](docs/screenshots/dashboard/dashboard-overview.png)

## Problem

An Equb (ዕቁብ) is a savings circle: everyone pays the same amount each period and one member takes the whole pot,
until all have been paid once (5 members × 1,000 ETB monthly → 5,000 ETB to one member each month). It works on trust:
one organizer holds the cash, records are on paper, the order is argued over, and people sometimes stop paying after
they collect.

## Solution

| | **Solana Equb** | **ETB Equb (Chapa)** |
|---|---|---|
| Currency | EQUSD — devnet demo SPL token (6 decimals) | Ethiopian Birr |
| Who holds the money | a vault owned by the Equb program (PDA). **Nobody**, including the organizer, can withdraw | Chapa merchant account; funds are **not** secured by the smart contract |
| Contribution counts when | the program accepted it (server re-reads the chain before recording) | the server verified it with Chapa's verify API |
| Payout | program pays the full pot to the scheduled member, only when all paid, only once; any member can trigger | organizer transfers and records a reference — shown as *unverified manual record* |
| Stalled round | contributors reclaim their own deposit on-chain after deadline + grace | handled off-platform |
| Wallet needed | yes (Phantom / Solflare, verified by signed message) | no |

Plus an **AI assistant** (English/Amharic) that reads only your own verified records through read-only tools and can
never move money. **What blockchain can't fix:** a member who already collected can still stop paying — we say so in the app.

## Features

Create (3-step with live pot/schedule) · invite codes & links · payout order fixed before start · per-Equb roles ·
round engine with grace periods and overdue detection · on-chain escrow, contributions, payouts, refunds · Chapa
checkout, verification, webhook, reconciliation, receipts · transaction history with Explorer/receipt proof ·
in-app notifications & reminders · AI chat + summaries with honest fallback · responsive UI.

| | |
|---|---|
| ![Solana Equb](docs/screenshots/solana/solana-equb-round2-devnet.png) | ![Landing](docs/screenshots/general/landing-page-desktop.png) |

## Architecture

```mermaid
flowchart LR
  B[Browser + wallet] -->|Clerk session| N[Next.js server]
  N --> DB[(Neon Postgres)]
  N -->|verify| C[(Chapa)]
  N -->|read-only tools| G[(Gemini)]
  B -->|signed txs| S[(Equb program · Solana devnet)]
  N -->|verify tx + account + events, then mirror| S
```

Details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) · Security: [docs/SECURITY.md](docs/SECURITY.md)

## Technology

Next.js 15 (App Router, TypeScript) · Tailwind v4 (Velzon template) · Clerk · Neon PostgreSQL + Drizzle ORM ·
Anchor 1.2 (Rust) + SPL Token · `@anchor-lang/core`, `@solana/web3.js`, Solana wallet adapter · Chapa · Vercel AI SDK 7
+ Google Gemini · Zod · Vitest + PGlite · Playwright.

## Repository structure

| Path | What | README |
|---|---|---|
| `anchor/` | Solana program + tests | [program README](anchor/programs/equb/README.md) |
| `src/app/` | pages, server actions, API routes | [app README](src/app/README.md) |
| `src/lib/equb/` | business logic, money, schedule, insights | [README](src/lib/equb/README.md) |
| `src/lib/db/` | schema, client, migrations | [README](src/lib/db/README.md) |
| `src/lib/auth/` | authentication & per-Equb authorization | [README](src/lib/auth/README.md) |
| `src/lib/solana/` | PDA/ix builders, wallet proof, chain sync | [README](src/lib/solana/README.md) |
| `src/lib/payments/chapa/` | ETB payments | [README](src/lib/payments/chapa/README.md) |
| `src/lib/ai/` | assistant, tools, summaries | [README](src/lib/ai/README.md) |
| `src/lib/notifications/` | notifications, audit, reminders | [README](src/lib/notifications/README.md) |
| `src/components/` | UI (Velzon-derived) | [README](src/components/README.md) |
| `tests/`, `scripts/` | tests; demo/ops scripts | [tests](tests/README.md), [scripts](scripts/README.md) |
| `docs/` | guides, evidence, screenshots | [reviewer guide](docs/AI_REVIEW_GUIDE.md) |

## Getting started

```bash
npm install
cp .env.example .env.local     # Clerk, Neon, Chapa (test), Gemini (free tier), Solana devnet ids
npm run db:migrate
npm run dev                    # http://localhost:3000
```

Every variable, where to get it and what breaks without it: [docs/DEMO_GUIDE.md](docs/DEMO_GUIDE.md#1-setup).
Demo data: `npm run demo:solana -- --organizer-email you@x.com` (real devnet round) and `npm run demo:seed -- --viewer-email you@x.com`.

## Smart contract

```bash
npm run anchor:build && npm run solana:sync-idl   # build (SBPF v0) + copy IDL/types to the app
npm run test:program                              # 17 tests on a local validator
solana program deploy anchor/target/deploy/equb.so --program-id anchor/target/deploy/equb-keypair.json -u devnet
npm run solana:setup-token                         # EQUSD demo mint
```

## Tests

```bash
npm test               # 48 unit + integration (PGlite, real migrations)
npm run test:solana    # chain → server → DB on a throwaway validator
npm run test:e2e -- --project=e2e   # 9 browser tests (app running, Clerk dev keys)
npm run typecheck && npm run lint && npm run build
```

Results: [docs/TEST_REPORT.md](docs/TEST_REPORT.md).

## Security & limitations (short)

Server-side auth and per-Equb authorization (404 for non-members), Zod everywhere, verified Chapa payments, verified
on-chain records, signed-nonce wallet proofs, idempotent settlement backed by DB constraints, no keys stored, AI cannot
act. **Not yet tested**: real Chapa checkout (configured key rejected), Gemini responses (no key), browser-extension
signing (not automatable). Not audited; devnet only; deployer holds the upgrade authority. Full list in
[SECURITY.md](docs/SECURITY.md) and [TEST_REPORT.md](docs/TEST_REPORT.md#not-tested--blocked-honest-list).

## Future work

Chapa Transfers for ETB payouts · chain indexer + scheduled SMS/Telegram reminders · Solana Mobile client · audited
mainnet deployment with a regulated stablecoin and multisig upgrade authority · collateral/insurance options.

## How the Velzon template was adapted

This repository began as a Next.js 15 + Tailwind v4 re-implementation of the **Velzon** admin template by
**Themesbrand**, preserved unchanged in the first commit (`087bdf7`). We kept its vertical layout, sidebar/topbar,
page-title, card/table/form styling patterns, auth-page layout and FAQ accordion; replaced the palette, typography
tokens, logo, favicon and all copy; and removed ~90 demo routes and components. All Equb functionality was built during
the hackathon. Velzon is a commercial template by Themesbrand; its use is subject to its license from the original
purchaser. No license file was present in the template copy we received.

## License

Project code: to be decided by the team before publishing. Template-derived UI remains subject to the Velzon license.
