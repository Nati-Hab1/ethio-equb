<p align="center"><img src="public/brand/equb-mark.svg" width="72" alt="Equb logo"></p>

# Equb

**Equb brings Ethiopia's traditional rotating savings system into the digital age through transparent Solana-based
escrow and AI-powered financial assistance.**

> 🔎 **Reviewers start here → [docs/AI_REVIEW_GUIDE.md](docs/AI_REVIEW_GUIDE.md)** (feature → code → test → evidence map)
> · [Hackathon submission](docs/HACKATHON_SUBMISSION.md) · [Test report](docs/TEST_REPORT.md) · [Screenshots](docs/screenshots/README.md)

| | |
|---|---|
| Live app | [ethio-equb-aeqb.onrender.com](https://ethio-equb-aeqb.onrender.com) (Render free tier — first load after idle may take ~50 s) |
| Solana program (devnet) | [`FFibFJ1gkF7Zpot6YvBuCYW1UyLXiSeTb3SZHp9s1sxM`](https://explorer.solana.com/address/FFibFJ1gkF7Zpot6YvBuCYW1UyLXiSeTb3SZHp9s1sxM?cluster=devnet) |
| Example payout tx (devnet) | [`5Z9yt38f…5huYB`](https://explorer.solana.com/tx/5Z9yt38fgxFssW9FFef7wws3ncTteZHEq3d1r1CBkoqFveQNAhHrwijD6KdViubcQuN9QbddHM2AxWPKMMN5huYB?cluster=devnet) — all 12 demo txs in [evidence](docs/evidence/solana-demo-devnet.json) |
| Status | Hackathon prototype · Solana devnet · EQUSD demo token · **no real money** |

![Dashboard](docs/screenshots/dashboard/dashboard-overview.png)

## Problem

An Equb (ዕቁብ) is a savings circle: everyone pays the same amount each period and one member takes the whole pot,
until all have been paid once (5 members × 1,000 Birr monthly → 5,000 Birr to one member each month). It works on
trust: one organizer holds the cash, records are on paper, the order is argued over, and people sometimes stop paying
after they collect.

## Solution

Every Equb in this app settles on **Solana**:

| | What happens |
|---|---|
| Who holds the money | A vault owned by the Equb program (a PDA). **Nobody**, including the organizer, can withdraw. |
| Contributions | Each member pays exactly the agreed amount of EQUSD (devnet demo SPL token, 6 decimals), once per round, from their own wallet (Phantom / Solflare). |
| Recording | The server re-reads every transaction and the on-chain account before recording anything; client-supplied signatures are only hints. |
| Payout | The program pays the full pot only to the member scheduled for the round, only after everyone paid, only once. Any member can trigger it, so the organizer can't block it. |
| Stalled round | After the deadline + grace period, contributors of that round can reclaim their own deposit on-chain. |
| Transparency | Every contribution and payout links to Solana Explorer. |

Plus an **AI assistant** (English/Amharic, Google Gemini) that reads only your own verified records through read-only
tools and can never move money. **What blockchain can't fix:** a member who already collected can still stop paying —
we say so in the app.

> **Change log (2026-11-29):** the Ethiopian-Birr payment option via Chapa was removed because the Chapa API was
> not usable with the available credentials; Equb is now Solana-only. Existing ETB test records were deleted by
> migration [`0001`](drizzle/0001_remove_etb_data.sql) and the schema narrowed in [`0002`](drizzle/0002_narrow_schema_solana_only.sql).
> The AI default model was updated after `gemini-2.5-flash` was retired for new users, and the chat endpoint wiring was fixed.

## Features

Create (3-step with live pot/schedule) · invite codes & links · payout order fixed before start · per-Equb roles ·
signed-nonce wallet verification · on-chain escrow, contributions, payouts, stalled-round refunds · server-side
transaction verification and chain→DB mirroring · transaction history with Explorer proof · wallet balances ·
in-app notifications & reminders · AI chat + summaries (EN/AM) with honest fallback · responsive UI.

| | |
|---|---|
| ![Solana Equb](docs/screenshots/solana/solana-equb-round2-devnet.png) | ![AI assistant](docs/screenshots/ai-assistant/ai-chat-english.png) |

## Architecture

```mermaid
flowchart LR
  B[Browser + wallet] -->|Clerk session| N[Next.js server]
  N --> DB[(Neon Postgres)]
  N -->|read-only tools| G[(Gemini)]
  B -->|signed txs| S[(Equb program · Solana devnet)]
  N -->|verify tx + account + events, then mirror| S
```

Details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) · Security: [docs/SECURITY.md](docs/SECURITY.md)

## Technology

Next.js 15 (App Router, TypeScript) · Tailwind v4 (Velzon template) · Clerk · Neon PostgreSQL + Drizzle ORM ·
Anchor 1.2 (Rust) + SPL Token · `@anchor-lang/core`, `@solana/web3.js`, Solana wallet adapter · Vercel AI SDK 7 +
Google Gemini · Zod · Vitest + PGlite · Playwright · Render.

## Repository structure

| Path | What | README |
|---|---|---|
| `anchor/` | Solana program + tests | [program README](anchor/programs/equb/README.md) |
| `src/app/` | pages, server action, API routes | [app README](src/app/README.md) |
| `src/lib/equb/` | round engine, money, schedule, insights | [README](src/lib/equb/README.md) |
| `src/lib/db/` | schema, client, migrations | [README](src/lib/db/README.md) |
| `src/lib/auth/` | authentication & per-Equb authorization | [README](src/lib/auth/README.md) |
| `src/lib/solana/` | PDA/ix builders, wallet proof, chain sync | [README](src/lib/solana/README.md) |
| `src/lib/ai/` | assistant, tools, summaries, model fallback | [README](src/lib/ai/README.md) |
| `src/lib/notifications/` | notifications, audit, reminders | [README](src/lib/notifications/README.md) |
| `src/components/` | UI (Velzon-derived) | [README](src/components/README.md) |
| `tests/`, `scripts/` | tests; demo/ops scripts | [tests](tests/README.md), [scripts](scripts/README.md) |
| `docs/` | guides, evidence, screenshots | [reviewer guide](docs/AI_REVIEW_GUIDE.md) |

## Getting started

```bash
npm install
cp .env.example .env.local     # Clerk, Neon, Gemini (free tier), Solana devnet ids
npm run db:migrate
npm run dev                    # http://localhost:3000
```

Every variable, where to get it and what breaks without it: [docs/DEMO_GUIDE.md](docs/DEMO_GUIDE.md#1-setup).
Demo data: `npm run demo:solana -- --organizer-email you@x.com` runs a real devnet round.

## Smart contract

```bash
npm run anchor:build && npm run solana:sync-idl   # build (SBPF v0) + copy IDL/types to the app
npm run test:program                              # 17 tests on a local validator
solana program deploy anchor/target/deploy/equb.so --program-id anchor/target/deploy/equb-keypair.json -u devnet
npm run solana:setup-token                         # EQUSD demo mint
npm run solana:fund -- <WALLET> 500                # give a test wallet EQUSD
```

## Tests

```bash
npm test               # unit + integration (PGlite, real migrations)
npm run test:solana    # chain → server → DB on a throwaway validator
npm run test:e2e -- --project=e2e   # browser tests (app running, Clerk dev keys)
npm run typecheck && npm run lint && npm run build
```

Results: [docs/TEST_REPORT.md](docs/TEST_REPORT.md).

## Security & limitations (short)

Server-side auth and per-Equb authorization (404 for non-members), Zod everywhere, verified on-chain records,
signed-nonce wallet proofs, idempotent settlement backed by DB constraints, no keys stored, AI cannot act.
Not audited; devnet only; the deployer holds the program upgrade authority; the Gemini free tier is rate-limited
(the app falls back to a lighter model, then to labelled rule-based summaries). Full list in
[SECURITY.md](docs/SECURITY.md) and [TEST_REPORT.md](docs/TEST_REPORT.md#not-tested--known-limits).

## Future work

Local fiat on-ramps (e.g. a licensed ETB provider) once credentials and compliance allow · chain indexer + scheduled
SMS/Telegram reminders · Solana Mobile client · audited mainnet deployment with a regulated stablecoin and multisig
upgrade authority · collateral/insurance options.

## How the Velzon template was adapted

This repository began as a Next.js 15 + Tailwind v4 re-implementation of the **Velzon** admin template by
**Themesbrand**, preserved unchanged in the first commit (`087bdf7`). We kept its vertical layout, sidebar/topbar,
page-title, card/table/form styling patterns, auth-page layout and FAQ accordion; replaced the palette, typography
tokens, logo, favicon and all copy; and removed ~90 demo routes and components. All Equb functionality was built during
the hackathon. Velzon is a commercial template by Themesbrand; its use is subject to its license from the original
purchaser. No license file was present in the template copy we received.

## License

Project code: to be decided by the team before publishing. Template-derived UI remains subject to the Velzon license.
