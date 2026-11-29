# Database (Neon PostgreSQL + Drizzle ORM)

**Purpose.** Relational store for users, Equbs, rounds, obligations, payments, payouts, notifications and audit logs.
Every Equb settles on Solana, so for money it is a *mirror* of chain state used for fast dashboards; it is the system of record only for app data (users, invites, notifications, audit log).

| File | Responsibility |
|---|---|
| [schema.ts](schema.ts) | All tables, enums, relations, indexes, CHECK and UNIQUE constraints (heavily commented) |
| [client.ts](client.ts) | `getDb()` — node-postgres pool (works with Neon); `setTestDatabase()` for PGlite in tests |
| [../../../drizzle/0000_init.sql](../../../drizzle/0000_init.sql) | Initial schema |
| [../../../drizzle/0001_remove_etb_data.sql](../../../drizzle/0001_remove_etb_data.sql) | Data-only: deletes ETB/Chapa Equbs and their rows (2026-11-29) |
| [../../../drizzle/0002_narrow_schema_solana_only.sql](../../../drizzle/0002_narrow_schema_solana_only.sql) | Narrows enums to the Solana model, drops Chapa-only columns, adds `equbs_solana_only` |
| [../../../drizzle.config.ts](../../../drizzle.config.ts) | drizzle-kit config (reads `DATABASE_URL` from `.env.local`) |

## Entity relationships

```mermaid
erDiagram
  users ||--o{ wallets : "verified addresses"
  users ||--o{ wallet_challenges : "single-use nonces"
  users ||--o{ equbs : organizes
  users ||--o{ equb_members : "member of"
  equbs ||--o{ equb_members : has
  equbs ||--o{ rounds : "N rounds"
  rounds }o--|| equb_members : "recipient"
  rounds ||--o{ contributions : "N obligations"
  equb_members ||--o{ contributions : owes
  contributions ||--o{ payments : "attempts"
  rounds ||--o| payouts : "at most one"
  users ||--o{ notifications : receives
  equbs ||--o{ audit_logs : "history"

  equbs {
    uuid id PK
    bigint contribution_amount "minor units"
    enum currency "EQUSD"
    enum payment_model "solana_spl"
    enum status "pending_chain|open|active|completed|cancelled"
    int current_round
    text invite_code UK
    text solana_address UK "Equb PDA"
    bigint solana_equb_seed
  }
  payments {
    text tx_ref UK "Solana signature"
    text solana_signature UK
    enum status "pending|success|failed"
  }
  payouts {
    uuid round_id UK
    enum method "solana_program"
    text solana_signature UK
  }
```

## Financial data types

- Every amount is `bigint` **minor units** (EQUSD 6-decimal base units). Drizzle maps them to JS `bigint`.
  Conversion code lives in [`src/lib/equb/money.ts`](../equb/money.ts) and never uses floating point.
- `rounds.expected_amount = contribution_amount × members`; `rounds.confirmed_amount` only increases inside
  `settleContribution` and is constrained `confirmed ≤ expected`.

## Integrity constraints (the database is the last line of defence)

| Invariant | Constraint |
|---|---|
| Solana-only, with on-chain identity | `CHECK equbs_solana_only` (model `solana_spl`, currency `EQUSD`, seed and mint present) |
| 2–20 members, positive amount, grace 0–14 | `CHECK` constraints on `equbs` |
| No duplicate membership | `UNIQUE (equb_id, user_id)` |
| One seat per payout position | `UNIQUE (equb_id, payout_position)` (reorders use a two-phase update) |
| One round per number | `UNIQUE (equb_id, round_number)` |
| One obligation per member per round | `UNIQUE (round_id, member_id)` on contributions |
| Payment references unique | `UNIQUE tx_ref`, `UNIQUE solana_signature` |
| At most one successful payment per obligation | partial `UNIQUE (contribution_id) WHERE status='success'` |
| At most one payout per round | `UNIQUE payouts.round_id`, `UNIQUE payouts.solana_signature` |
| A wallet belongs to one account | `UNIQUE wallets.address` |
| Nonces single-use | `UNIQUE wallet_challenges.nonce` + atomic `UPDATE … WHERE used_at IS NULL` |
| Notifications not duplicated | `UNIQUE (user_id, dedupe_key)` |

Concurrency: money-changing paths run in transactions and take `SELECT … FOR UPDATE` row locks on the Equb
during chain sync.

## Source-of-truth decisions

| Data | Authority | DB role |
|---|---|---|
| Solana Equb rules, members/order, round, contributions, escrow balance, payouts | **Solana program account + events** | mirror written only by [`syncEqubFromChain`](../solana/sync.ts) |
| Identity | **Clerk** | `users` row lazily synced by [`requireUser`](../auth/session.ts) |

Timestamps are `timestamptz` (UTC) and rendered in `Africa/Addis_Ababa` ([`src/lib/format.ts`](../format.ts)).

## Commands

```bash
npm run db:generate   # after editing schema.ts -> new SQL in drizzle/
npm run db:migrate    # apply to DATABASE_URL (Neon)
npm run db:studio     # browse data
```

Migrations were applied to the configured Neon database (PostgreSQL 18.7): `0000` on 2026-11-28; `0001` and `0002` on
2026-11-29. Removing the Chapa model was split into two migrations so it caused no downtime: `0001` (data only) is safe
with both old and new code; `0002` (schema) ran after the Solana-only code was live. Both were rehearsed on PGlite with
representative data first.
Tests run the same migrations against in-memory PGlite ([tests/helpers/db.ts](../../../tests/helpers/db.ts)).

## Limitations

- The Neon database used during development also contains unrelated tables from another project; a dedicated
  database/branch is recommended for deployment.
- No soft-delete / data-retention policy yet. No row-level security (authorization is enforced in the service layer).
