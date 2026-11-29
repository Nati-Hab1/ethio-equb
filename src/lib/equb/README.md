# Equb business logic

**Purpose.** Creating Equbs and the round engine that the Solana chain sync drives. No function here moves money; money moves only on-chain.

| File | Responsibility | Key entry points |
|---|---|---|
| [money.ts](money.ts) | Exact bigint money: parse, format, pot | `parseAmount`, `formatMoney`, `toDecimalString`, `potPerRound` |
| [schedule.ts](schedule.ts) | Pure date math for rounds | `buildSchedule`, `roundDueDate`, `isOverdue`, `relativeDays` |
| [invite.ts](invite.ts) | CSPRNG invite codes and on-chain seeds | `generateInviteCode`, `generateEqubSeed` |
| [service.ts](service.ts) | Create + round engine (server-only, transactional), called by [chain sync](../solana/sync.ts) | `createEqub`, `getInvitePreview`, `activateEqubRounds`, `settleContribution`, `recordPayoutAndAdvance` |
| [queries.ts](queries.ts) | Read models for pages, scoped to the user | `getDashboard`, `listMyEqubs`, `getEqubDetail`, `getTransactions` |
| [insights.ts](insights.ts) | Deterministic insight sentences | `computeEqubInsights` |

UI entry points: server actions in [`src/app/(app)/equbs/actions.ts`](../../app/%28app%29/equbs/actions.ts).

## Lifecycle

```mermaid
stateDiagram-v2
  [*] --> pending_chain: create (app)
  pending_chain --> open: initialize_equb confirmed (sync)
  open --> open: join_equb / set_payout_order (sync)
  open --> active: start_equb (full group) — rules locked
  active --> active: round k paid out → round k+1
  active --> completed: last round paid out
  active --> cancelled: stalled round refunded (Solana)
```

Per round: `upcoming → collecting → payout_ready (all N paid) → paid_out`.

## Business rules (and where enforced)

| Rule | Enforcement |
|---|---|
| N members ⇒ N rounds; position k is paid in round k | `activateEqubRounds` |
| Payout order editable only while `open`; must be a permutation | on-chain `set_payout_order` (organizer only) |
| Join only if open, not full, not already a member | on-chain `join_equb` + DB unique index on (equb, user) |
| Start only by organizer and only when full | program `start_equb`; sync then calls `activateEqubRounds` |
| A contribution counts only for the current round, once | `settleContribution` (round check + conditional update) |
| Round is payout-eligible only when every obligation is paid | `maybeMarkRoundReady` |
| One payout per round, only current round, then advance | `recordPayoutAndAdvance` + unique index |
| Amounts always from chain state, never from the client | program uses `contribution_amount`; sync cross-checks event + vault delta |
| Overdue = after due date **plus grace** | `isOverdue` |

Roles are **per Equb** (organizer of one, member of another) — see [`../auth/README.md`](../auth/README.md).

## Error handling

Service functions throw `AppError` with safe messages (`NOT_FOUND`, `FORBIDDEN`, `CONFLICT`, `VALIDATION`);
actions convert them to `{ ok: false, error }` ([`src/lib/errors.ts`](../errors.ts)).

## Testing

[`tests/integration/equb-lifecycle.test.ts`](../../../tests/integration/equb-lifecycle.test.ts) (13 tests, real Postgres via PGlite) and
[`tests/unit/money-schedule.test.ts`](../../../tests/unit/money-schedule.test.ts).

## Screenshots

![Create review](../../../docs/screenshots/equb-management/create-equb-step3-review.png)
![Awaiting on-chain setup](../../../docs/screenshots/equb-management/equb-pending-chain.png)

## Limitations

- Members cannot leave or be removed after joining (status enum exists, no UI).
- Schedules start on the configured date or at start time; there is no pause/resume.
- On-chain deadlines use 30-day "months"; the app displays calendar months.
