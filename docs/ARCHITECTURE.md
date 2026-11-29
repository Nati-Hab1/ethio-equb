# Architecture

## Overview

```mermaid
flowchart TB
  subgraph Browser
    UI[Next.js pages<br/>Velzon-based UI]
    WA[Wallet adapter<br/>Phantom / Solflare]
  end
  subgraph Render["Next.js server (Render, Node 24)"]
    MW[middleware.ts<br/>Clerk auth gate]
    SC[Server components<br/>+ create action]
    API[Route handlers<br/>/api/*]
    SVC[lib/equb<br/>round engine]
    SYNC[lib/solana/sync<br/>chain verifier]
    AI[lib/ai<br/>read-only tools]
  end
  Clerk[(Clerk)]
  Neon[(Neon Postgres)]
  Sol[(Solana devnet<br/>Equb program + PDA vaults)]
  Gemini[(Google Gemini<br/>flash → flash-lite fallback)]

  UI --> MW --> SC
  UI --> API
  SC --> SVC --> Neon
  API --> SYNC --> Sol
  SYNC --> SVC
  API --> AI --> Gemini
  AI --> SVC
  WA -- signed txs --> Sol
  UI -- signature hint --> API
  MW -. sessions .-> Clerk
  SC -. user sync .-> Clerk
```

**Boundaries.** The browser only (a) renders and (b) asks the user's wallet to sign transactions. It never decides
that money moved. Every money rule — membership, amounts, payout eligibility, round progression — is enforced by the
Solana program, and the server records a Solana fact only after reading it from the chain.

> History: until 2026-11-29 the app also had an ETB/Chapa payment model with an off-chain ledger. It was removed (the
> Chapa API was not usable with the available credentials); see migrations `0001`/`0002` in [`drizzle/`](../drizzle).

## Components and why

| Concern | Choice | Reason |
|---|---|---|
| App | Next.js 15 App Router, TypeScript, Tailwind v4 | already the stack of the Velzon template in this repo; server components keep data access server-side |
| UI | Velzon template components (re-styled) | requirement; accelerated layout, cards, tables, auth pages |
| Auth | Clerk (Core 3) | hosted auth, sessions, profile UI; per-Equb roles stay in our DB |
| DB | Neon Postgres + Drizzle, `pg` driver | relational integrity; `pg` supports interactive transactions (Neon HTTP driver doesn't); keep-alive pool |
| Chain | Solana devnet, Anchor 1.2 (Rust), SPL Token | a PDA-controlled escrow removes organizer custody risk |
| Wallets | Solana wallet adapter (Wallet Standard auto-detect) | Phantom + Solflare without bundling adapters |
| AI | Vercel AI SDK 7 + `@ai-sdk/google` (Gemini free tier) | streaming + tool calling; model fallback via middleware |
| Hosting | Render (Blueprint `render.yaml`) | simple Node service; Vercel also supported |
| Tests | Vitest + PGlite, Anchor test validator, Playwright | real Postgres semantics and a real chain without cloud deps |

## Data ownership

| Data | Source of truth | Where mirrored |
|---|---|---|
| Identity, sessions | Clerk | `users` (lazy upsert) |
| Equb rules, members, order, round state, escrow balance, contributions, payouts | **Equb program account + events** | `equbs`, `equb_members`, `rounds`, `contributions`, `payments`, `payouts` via `syncEqubFromChain` |
| Invites, notifications, audit log | app (Postgres) | — |
| Insights, summary facts | computed from DB | not stored (AI phrasing cached in memory for 6 h) |

## Equb creation & membership

```mermaid
sequenceDiagram
  actor O as Organizer
  actor M as Member
  participant App
  participant P as Equb program
  O->>App: create (3-step form) → Zod → createEqub (pending_chain, random u64 seed)
  O->>P: initialize_equb + join_equb (one tx, organizer's verified wallet)
  App->>P: sync → verify tx + account → status open, PDA stored
  O-->>M: invite code / link
  M->>App: /join/CODE (terms, order, rules)
  M->>P: join_equb (verified wallet)
  M->>App: sync → seat mirrored from on-chain members
  O->>P: set_payout_order (optional), start_equb (full only)
  App->>P: sync → activateEqubRounds: N rounds × N obligations, rules locked
```

## Contribution, escrow and payout

See [src/lib/solana/README.md](../src/lib/solana/README.md#contribution-and-payout-flow) for the sequence diagram and the
verification rules, and [anchor/programs/equb/README.md](../anchor/programs/equb/README.md) for program invariants.

```mermaid
flowchart LR
  A[Member wallet ATA] -- contribute: exactly amount, once per round --> V[(Vault token account<br/>authority = Equb PDA)]
  V -- release_payout: full pot, only when all paid,<br/>only to members[round], once --> R[Scheduled recipient ATA]
  V -- claim_refund: only after deadline+grace,<br/>only own deposit, once --> A
  O[Organizer] -. no instruction can move vault funds .-x V
```

## AI data access

See [src/lib/ai/README.md](../src/lib/ai/README.md#data-access). Deterministic code computes every fact; the model only
phrases them, through read-only tools bound to the authenticated user. Chat uses `gemini-3.5-flash` with an automatic
fallback to `gemini-3.5-flash-lite` (quota/404/5xx); summaries use the lite model and are cached.

## Client vs server, verified vs pending

| | Client | Server |
|---|---|---|
| Contributions / payouts | wallet signs; UI shows signing → confirming → server verifying → done/failed | verifies tx + account + events + vault delta; writes `success` rows with the signature |
| AI | chat UI, safe Markdown rendering | tools, authorization, minimisation, model call + fallback |
| Money math | display only (chart geometry) | bigint minor units everywhere |

## Error handling

- `AppError` codes map to HTTP statuses; messages are user-safe. Unknown errors are logged server-side and returned
  as a generic 500 ([src/lib/errors.ts](../src/lib/errors.ts)).
- RPC failures → retries with backoff on HTTP 429; immutable transactions are cached.
- Sync reports drift between DB and chain instead of silently "fixing" it.
- AI: recoverable model errors switch to the fallback model; if AI is unavailable, summaries use labelled rule-based
  text and chat shows a clear "quota may be used up" message.
- DB: keep-alive pool with idle recycling to avoid stale connections to Neon.

## Deployment

```mermaid
flowchart LR
  GH[GitHub main] -->|auto-deploy| R[Render web service<br/>Node 24, Frankfurt]
  R --> N[(Neon)]
  R --> C[(Clerk)]
  R --> G[(Gemini)]
  R --> S[(Solana devnet RPC)]
  D[Developer machine<br/>anchor build/deploy, db:migrate] --> S
  D --> N
```

Program deployment and DB migrations are separate, manual steps, recorded in [evidence/](evidence/).
See [DEMO_GUIDE.md](DEMO_GUIDE.md#deploying-to-render-current-deployment).

## Trade-offs

- **Pull-based chain sync** (after user actions / refresh) instead of an indexer: simpler and verifiable; adds RPC
  calls per sync. A Helius webhook or queue consumer would be the scalable path.
- **Demo token instead of devnet USDC**: lets anyone be funded instantly; the program is mint-agnostic (mint fixed per Equb).
- **`release_payout` merges advance/complete**: fewer states, impossible to pay twice or advance unpaid.
- **Solana-only**: one trust model, fully on-chain; local fiat rails can be added later as a separate, clearly labelled model.
- **In-memory rate limits and summary cache**: adequate for a demo; not shared across instances.
