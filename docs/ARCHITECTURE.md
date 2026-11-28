# Architecture

## Overview

```mermaid
flowchart TB
  subgraph Browser
    UI[Next.js pages<br/>Velzon-based UI]
    WA[Wallet adapter<br/>Phantom / Solflare]
  end
  subgraph Vercel["Next.js server (Vercel Functions)"]
    MW[middleware.ts<br/>Clerk auth gate]
    SC[Server components<br/>+ server actions]
    API[Route handlers<br/>/api/*]
    SVC[lib/equb service<br/>round engine]
    SYNC[lib/solana/sync<br/>chain verifier]
    PAY[lib/payments/chapa]
    AI[lib/ai<br/>read-only tools]
  end
  Clerk[(Clerk)]
  Neon[(Neon Postgres)]
  Sol[(Solana devnet<br/>Equb program + PDA vaults)]
  Chapa[(Chapa API +<br/>hosted checkout)]
  Gemini[(Google Gemini)]

  UI --> MW --> SC
  UI --> API
  SC --> SVC --> Neon
  API --> PAY --> Chapa
  API --> SYNC --> Sol
  SYNC --> SVC
  API --> AI --> Gemini
  AI --> SVC
  WA -- signed txs --> Sol
  UI -- signature hint --> API
  MW -. sessions .-> Clerk
  SC -. user sync .-> Clerk
```

**Boundaries.** The browser only (a) renders, (b) asks the user's wallet to sign transactions and (c) redirects to
Chapa. It never decides that money moved. All decisions — membership, amounts, payout eligibility, round progression —
are made on the server (ETB) or by the Solana program (token Equbs), and the server only records Solana facts after
reading them from the chain.

## Components and why

| Concern | Choice | Reason |
|---|---|---|
| App | Next.js 15 App Router, TypeScript, Tailwind v4 | already the stack of the Velzon template in this repo; server components keep data access server-side |
| UI | Velzon template components (re-styled) | requirement; accelerated layout, cards, tables, auth pages |
| Auth | Clerk (Core 3) | hosted auth, sessions, profile UI; per-Equb roles stay in our DB |
| DB | Neon Postgres + Drizzle, `pg` driver | relational integrity for money; `pg` supports interactive transactions (Neon HTTP driver doesn't) |
| Chain | Solana devnet, Anchor 1.2 (Rust), SPL Token | PDA-controlled escrow is what removes organizer custody risk |
| Wallets | Solana wallet adapter (Wallet Standard auto-detect) | Phantom + Solflare without bundling adapters |
| ETB | Chapa hosted checkout + verify API | local rails (telebirr, CBE Birr) for users without crypto |
| AI | Vercel AI SDK 7 + `@ai-sdk/google` (Gemini free tier) | streaming + tool calling; free tier per team constraint |
| Tests | Vitest + PGlite, Anchor test validator, Playwright | real Postgres semantics and real chain without cloud deps |

## Data ownership

| Data | Source of truth | Where mirrored |
|---|---|---|
| Identity, sessions | Clerk | `users` (lazy upsert) |
| Solana Equb rules, members, order, round state, escrow, payouts | **Equb program account + events** | `equbs`, `equb_members`, `rounds`, `contributions`, `payments`, `payouts` via `syncEqubFromChain` |
| ETB payments | **Chapa verify API** | `payments` (`success` only after verify) |
| ETB payouts | organizer attestation (unverified) | `payouts.method = manual_etb` |
| Insights, summaries facts | computed from DB | not stored |

## Equb creation & membership

```mermaid
sequenceDiagram
  actor O as Organizer
  actor M as Member
  participant App
  participant P as Equb program
  O->>App: create (3-step form) → Zod → createEqub
  alt ETB
    App->>App: status open, organizer = seat 1, invite code
  else Solana
    App->>App: status pending_chain, random u64 seed
    O->>P: initialize_equb + join_equb (one tx, organizer wallet)
    App->>P: sync → verify → status open, PDA stored
  end
  O-->>M: invite code / link
  M->>App: /join/CODE (terms, order, rules)
  alt ETB
    M->>App: joinEtbEqub (row lock; dup/full/started checks)
  else Solana
    M->>P: join_equb (verified wallet)
    M->>App: sync → seat mirrored from on-chain members
  end
  O->>App: reorder seats (ETB action / set_payout_order tx)
  O->>App: start (full only) → N rounds × N obligations, rules locked
```

## Solana contribution, escrow and payout

See [src/lib/solana/README.md](../src/lib/solana/README.md#contribution-and-payout-flow) for the sequence diagram and the
verification rules, and [anchor/programs/equb/README.md](../anchor/programs/equb/README.md) for program invariants.

```mermaid
flowchart LR
  A[Member wallet ATA] -- contribute: exactly amount, once per round --> V[(Vault token account<br/>authority = Equb PDA)]
  V -- release_payout: full pot, only when all paid,<br/>only to members[round], once --> R[Scheduled recipient ATA]
  V -- claim_refund: only after deadline+grace,<br/>only own deposit, once --> A
  O[Organizer] -. no instruction can move vault funds .-x V
```

## Chapa payment

See [src/lib/payments/chapa/README.md](../src/lib/payments/chapa/README.md#flow). Key point: callback, webhook, return
page and manual "check status" all converge on `verifyAndSettlePayment`, which re-queries Chapa and settles idempotently.

## AI data access

See [src/lib/ai/README.md](../src/lib/ai/README.md#data-access). Deterministic code computes every fact; the model only
phrases them, through read-only tools bound to the authenticated user.

## Client vs server, verified vs pending

| | Client | Server |
|---|---|---|
| ETB | redirect to Chapa | create `pending` payment → verify with Chapa → `success`/`failed` |
| Solana | wallet signs; shows signing/confirming/verifying states | verifies tx + account + events; writes `success` rows with signature |
| AI | chat UI | tools, authorization, minimisation, model call |
| Money math | display only (chart geometry) | bigint minor units everywhere |

Payment collection (contributions) and payout settlement are separate paths: Solana payouts are program transfers;
ETB payouts are manual organizer records clearly labelled unverified.

## Error handling

- `AppError` codes map to HTTP statuses; messages are user-safe. Unknown errors are logged server-side and returned
  as a generic 500 ([src/lib/errors.ts](../src/lib/errors.ts)).
- Provider failures (Chapa, RPC) → `PROVIDER_ERROR` / retries with backoff for RPC 429. Webhook returns 503 on transient
  failure so Chapa retries (up to 10× / 72 h per Chapa docs).
- Sync reports drift between DB and chain instead of silently "fixing" it.

## Deployment

```mermaid
flowchart LR
  GH[GitHub repo] --> V[Vercel project<br/>Next.js, Node runtime]
  V --> N[(Neon)]
  V --> C[(Clerk)]
  V --> CH[(Chapa)]
  V --> G[(Gemini)]
  V --> S[(Solana devnet RPC)]
  D[Developer machine<br/>anchor build/deploy] --> S
```

Program deployment is a separate, manual step (`solana program deploy`), recorded in
[evidence/devnet-deploy-output.txt](evidence/devnet-deploy-output.txt). See [DEMO_GUIDE.md](DEMO_GUIDE.md#deploying-to-vercel).

## Trade-offs

- **Pull-based chain sync** (after user actions / refresh) instead of an indexer: simpler and verifiable; adds RPC
  calls per sync. A Helius webhook or Vercel Queue consumer would be the scalable path.
- **Demo token instead of devnet USDC**: lets anyone be funded instantly; contract is mint-agnostic (mint fixed per Equb).
- **`release_payout` merges advance/complete**: fewer states, impossible to pay twice or advance unpaid.
- **Manual ETB payouts**: honest about what is verified; avoids pretending a Chapa transfer happened.
- **In-memory rate limits**: adequate for a demo; not global across instances.
