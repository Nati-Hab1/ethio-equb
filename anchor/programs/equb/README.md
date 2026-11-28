# Equb Solana program (Anchor)

On-chain escrow and rules engine for **Solana Equbs**. Source: [`src/lib.rs`](src/lib.rs) (single file, ~500 lines, heavily commented).
Tests: [`../../tests/equb.test.ts`](../../tests/equb.test.ts). Results (17/17 passed): [`docs/TEST_REPORT.md`](../../../docs/TEST_REPORT.md#solana-program-tests).

## Purpose

A traditional Equb depends on trusting the organizer to hold the pot and pay the right person. This program removes that
custody trust for token-based Equbs: contributions go into a vault whose only authority is a Program Derived Address, and
the program pays the pot only to the member scheduled for the round, only once everyone has paid, and only once.

## Accounts

| Account | Seeds | Owner / authority | Holds |
|---|---|---|---|
| `Equb` | `["equb", organizer, equb_id_le_u64]` | program | rules, members (payout order), round state, bitmasks |
| vault (SPL token account) | `["vault", equb]` | **authority = Equb PDA** | contributions for the current round |

`Equb` fields: `organizer, equb_id, mint, vault, contribution_amount, period_seconds, grace_seconds, max_members,
status (Open|Active|Completed|Cancelled), current_round (0-based), round_deadline, contributed_mask, refunded_mask,
rounds_paid, members: Vec<Pubkey> (max 20), bump, vault_bump`.

## Instructions

| Instruction | Signer | Preconditions (enforced) | Effect |
|---|---|---|---|
| `initialize_equb(equb_id, amount, max_members, period, grace)` | organizer | amount>0, 2≤members≤20, period≥60s, grace≤14d, pot fits u64 | creates Equb + vault (mint fixed) |
| `join_equb` | member | status Open, not full, not already a member | appends to `members` |
| `set_payout_order(order)` | organizer (`has_one`) | status Open, `order` is a permutation of `members` | replaces order |
| `start_equb` | organizer | status Open, group full | status Active, round 0, deadline = now+period. **Rules frozen.** |
| `contribute(round)` | member | Active, `round == current_round`, member, not yet paid, token mint == Equb mint, vault == stored vault | transfers exactly `contribution_amount` (from state, never from args) into vault |
| `release_payout(round)` | **any member** | Active, `round == current_round`, all bits set, destination owned by `members[current_round]` | transfers full pot from vault (PDA-signed), advances round or completes |
| `claim_refund(round)` | contributor | (Active and now > deadline+grace and round incomplete) or Cancelled; `round == current_round`; contributed; not yet refunded | first call cancels the Equb; returns exactly the member's own deposit |

The brief listed `advance_round` and `complete_equb` separately. They are folded into `release_payout` on purpose: paying
and advancing in one atomic instruction makes it impossible to pay a round twice or to advance without paying.

## Invariants and where they are enforced

| Invariant | Enforcement |
|---|---|
| Only members contribute; once per round | `position()` lookup → `NotMember`; `contributed_mask` bit → `AlreadyContributed` |
| Correct amount and mint | amount read from `equb.contribution_amount`; `mint` constrained `address = equb.mint`; `member_token` `token::mint = equb.mint` |
| Funds only in program-controlled escrow | vault `token::authority = equb` PDA; transfers out use PDA signer seeds |
| Organizer cannot withdraw | no instruction moves vault funds except `release_payout` (to scheduled recipient) and `claim_refund` (to original contributor) |
| Recipient cannot be substituted | `require_keys_eq!(recipient_token.owner, members[current_round])` → `WrongRecipient` |
| Payout only when round fully funded | `contributed_mask == full_mask` → `RoundIncomplete` |
| Each round paid once; no replay | `round == current_round` + atomic advance → replay fails with `WrongRound` |
| Each member paid exactly once | N members ⇒ N rounds, `members[r]` paid in round r, order frozen after start |
| Rules frozen after start | `set_payout_order`, `join_equb`, `start_equb` require `Open` |
| Account substitution | Equb PDA re-derived from stored seeds + bump on every instruction; vault `address = equb.vault` → `WrongVault` |
| Checked arithmetic | `checked_mul/checked_add` + `overflow-checks = true` in release profile |
| Refund cannot conflict with payout | refund requires incomplete round and sets `Cancelled`; payout requires `Active`. `refunded_mask` prevents double refund. |

## Trust assumptions and limits

- **Upgrade authority**: the deployer keypair (`solana address` of the deploying machine) can upgrade the program on devnet.
  A production deployment should transfer upgrade authority to a multisig or make the program immutable after audit.
- **No automatic execution**: Solana programs only run when a transaction is sent. Payouts need *some* member to click
  "Release payout" (any member can; the organizer cannot block it).
- **Social risk remains**: once a member has received the pot they could stop contributing. The program then lets the
  stalled round's contributors reclaim their deposits, but cannot recover funds already paid out. There is no collateral,
  credit scoring or insurance in this MVP.
- **Calendar months** are approximated as 30 days for on-chain deadlines (the app displays calendar dates).
- **Max 20 members** (bitmask in u32, fixed account size).
- Not audited. Devnet only.

## Build, test, deploy

```bash
cd anchor
NO_DNA=1 anchor build --arch v0              # SBPF v0 (the default v3 output is not loadable by the test validator)
NO_DNA=1 anchor test --skip-build --validator legacy   # solana-test-validator + vitest suite (tests/equb.test.ts)
solana program deploy target/deploy/equb.so --program-id target/deploy/equb-keypair.json -u devnet  # ~1.8 SOL rent
npm run solana:sync-idl                     # (repo root) copies IDL + types into src/lib/solana/idl
```

Program ID: `FFibFJ1gkF7Zpot6YvBuCYW1UyLXiSeTb3SZHp9s1sxM` (from `target/deploy/equb-keypair.json`), **deployed on devnet** 2026-11-28
(slot 527338742, upgrade authority `BWbESPPNnkNQt9hrnjgfLY8CJBywekwphTj9vSgafGE8`). Evidence: [devnet-deploy-output.txt](../../../docs/evidence/devnet-deploy-output.txt).
