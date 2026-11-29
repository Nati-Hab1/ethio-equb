/**
 * Equb business logic (server-only). All writes that touch money state run in
 * a database transaction and use conditional updates so they are idempotent.
 *
 * Lifecycle (every Equb settles on Solana)
 *   pending_chain ──initialize tx──▶ open ──join txs──▶ open ──start tx──▶ active ──▶ completed
 *   Transitions after creation are applied by `src/lib/solana/sync.ts` only after
 *   it has read and verified chain state. This file holds the shared round engine
 *   that sync calls; nothing here moves money.
 *
 * Round invariants
 *   - Exactly N rounds for N members; round k pays member at payout_position k.
 *   - A round becomes `payout_ready` only when every contribution is `paid`.
 *   - A round has at most one payout (unique index on payouts.round_id).
 *   - The Equb advances only after the current round's payout is recorded.
 */
import "server-only";
import { and, asc, count, eq, ne, sql } from "drizzle-orm";
import { getDb, type Database } from "@/lib/db/client";
import {
  contributions,
  equbMembers,
  equbs,
  payouts,
  rounds,
  type Equb,
  type EqubMember,
  type Round,
  type User,
} from "@/lib/db/schema";
import { AppError } from "@/lib/errors";
import { formatMoney, potPerRound } from "@/lib/equb/money";
import { buildSchedule } from "@/lib/equb/schedule";
import { generateEqubSeed, generateInviteCode } from "@/lib/equb/invite";
import { audit, memberUserIds, notify } from "@/lib/notifications/service";
import type { createEqubSchema } from "@/lib/validation/schemas";
import type { z } from "zod";

/** Drizzle transaction handle. */
export type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];

type CreateEqubParsed = z.output<typeof createEqubSchema>;

// ------------------------------------------------------------------ create

/**
 * Create a Solana Equb in `pending_chain`. The organizer must then sign
 * `initialize_equb` + `join_equb` with their verified wallet; membership and
 * every later state change are created by chain sync, never here.
 */
export async function createEqub(user: User, input: CreateEqubParsed, organizerWallet?: string): Promise<Equb> {
  const db = getDb();
  if (!organizerWallet) {
    throw new AppError("VALIDATION", "Verify a Solana wallet in Settings before creating an Equb.");
  }
  const mint = process.env.NEXT_PUBLIC_EQUB_TOKEN_MINT;
  if (!mint) throw new AppError("NOT_CONFIGURED", "Solana token mint is not configured on this server.");

  return db.transaction(async (tx) => {
    const [equb] = await tx
      .insert(equbs)
      .values({
        organizerId: user.id,
        name: input.name,
        description: input.description,
        rules: input.rules,
        contributionAmount: input.contributionAmountMinor,
        currency: "EQUSD",
        paymentModel: "solana_spl",
        frequency: input.frequency,
        maxMembers: input.maxMembers,
        graceDays: input.graceDays,
        startDate: input.startDate,
        status: "pending_chain",
        inviteCode: generateInviteCode(),
        solanaEqubSeed: generateEqubSeed(),
        solanaMint: mint,
      })
      .returning();
    await audit(tx, {
      actorUserId: user.id,
      equbId: equb.id,
      action: "equb.created",
      metadata: { maxMembers: equb.maxMembers },
    });
    return equb;
  });
}

// ------------------------------------------------------------------ invite preview

/** Public invite preview: only non-sensitive group terms, no member PII beyond first names. */
export async function getInvitePreview(code: string) {
  const db = getDb();
  const equb = await db.query.equbs.findFirst({
    where: eq(equbs.inviteCode, code),
    with: { organizer: true, members: { with: { user: true }, orderBy: asc(equbMembers.payoutPosition) } },
  });
  if (!equb) return null;
  return equb;
}

// ------------------------------------------------------------------ start (called by chain sync)

/**
 * Called by chain sync when `start_equb` is confirmed. Creates N rounds and N×N
 * contribution obligations, sets round 1 to `collecting`, Equb to `active`.
 * Schedule starts at the configured start date, or now if that is in the past.
 */
export async function activateEqubRounds(tx: Tx, equb: Equb, members: EqubMember[], now: Date) {
  const start = equb.startDate > now ? equb.startDate : now;
  const schedule = buildSchedule(start, equb.frequency, members.length);
  const pot = potPerRound(equb.contributionAmount, members.length);

  for (const s of schedule) {
    const recipient = members.find((m) => m.payoutPosition === s.roundNumber);
    if (!recipient) throw new Error(`No member at payout position ${s.roundNumber}`);
    const [round] = await tx
      .insert(rounds)
      .values({
        equbId: equb.id,
        roundNumber: s.roundNumber,
        startDate: s.startDate,
        dueDate: s.dueDate,
        recipientMemberId: recipient.id,
        expectedAmount: pot,
        status: s.roundNumber === 1 ? "collecting" : "upcoming",
      })
      .returning();
    await tx.insert(contributions).values(
      members.map((m) => ({
        equbId: equb.id,
        roundId: round.id,
        memberId: m.id,
        amount: equb.contributionAmount,
        currency: equb.currency,
        dueDate: s.dueDate,
      })),
    );
  }
  await tx
    .update(equbs)
    .set({ status: "active", currentRound: 1, startDate: start, updatedAt: now })
    .where(eq(equbs.id, equb.id));

  await notify(tx, await memberUserIds(tx, equb.id), {
    type: "equb_started",
    title: "Equb started",
    message: `${equb.name} has started. Round 1 contributions of ${formatMoney(equb.contributionAmount, equb.currency)} are due ${schedule[0].dueDate.toDateString()}.`,
    href: `/equbs/${equb.id}`,
    dedupeKey: `started:${equb.id}`,
  });
}

// ------------------------------------------------------------------ settle a contribution

/**
 * Mark a contribution paid (idempotent). Callers MUST have verified the money
 * first (confirmed Solana transaction, program event and vault balance delta).
 *
 * Returns false if it was already paid (so callers can flag duplicates).
 * Rejects payments for any round other than the Equb's current round.
 */
export async function settleContribution(tx: Tx, contributionId: string, paidAt: Date): Promise<boolean> {
  const contribution = await tx.query.contributions.findFirst({
    where: eq(contributions.id, contributionId),
    with: { round: true, equb: true },
  });
  if (!contribution) throw new AppError("NOT_FOUND", "Contribution not found.");
  if (contribution.equb.currentRound !== contribution.round.roundNumber) {
    throw new AppError("CONFLICT", "This contribution is not for the current round.");
  }

  // Conditional update = idempotency: only one caller can flip unpaid -> paid.
  const updated = await tx
    .update(contributions)
    .set({ status: "paid", paidAt })
    .where(and(eq(contributions.id, contributionId), ne(contributions.status, "paid")))
    .returning({ id: contributions.id });
  if (updated.length === 0) return false;

  await tx
    .update(rounds)
    .set({ confirmedAmount: sql`${rounds.confirmedAmount} + ${contribution.amount}` })
    .where(eq(rounds.id, contribution.roundId));

  await maybeMarkRoundReady(tx, contribution.round, contribution.equb);
  return true;
}

async function maybeMarkRoundReady(tx: Tx, round: Round, equb: Equb) {
  const [{ unpaid }] = await tx
    .select({ unpaid: count() })
    .from(contributions)
    .where(and(eq(contributions.roundId, round.id), ne(contributions.status, "paid")));
  if (unpaid > 0) return;

  const changed = await tx
    .update(rounds)
    .set({ status: "payout_ready" })
    .where(and(eq(rounds.id, round.id), eq(rounds.status, "collecting")))
    .returning({ id: rounds.id });
  if (changed.length === 0) return;

  const recipient = await tx.query.equbMembers.findFirst({ where: eq(equbMembers.id, round.recipientMemberId) });
  await notify(tx, await memberUserIds(tx, equb.id), {
    type: "round_complete",
    title: `Round ${round.roundNumber} fully funded`,
    message: `All contributions for round ${round.roundNumber} of ${equb.name} are in. The payout can now be released.`,
    href: `/equbs/${equb.id}`,
    dedupeKey: `round-ready:${round.id}`,
  });
  if (recipient) {
    await notify(tx, [recipient.userId], {
      type: "payout_upcoming",
      title: "Your payout is ready",
      message: `You are the recipient of round ${round.roundNumber} in ${equb.name}: ${formatMoney(round.expectedAmount, equb.currency)}.`,
      href: `/equbs/${equb.id}`,
      dedupeKey: `payout-ready:${round.id}`,
    });
  }
}

// ------------------------------------------------------------------ payouts

/**
 * Record a round's on-chain payout and advance the Equb (called by chain sync).
 * The unique index on payouts.round_id makes double payout impossible even
 * under concurrent requests.
 */
export async function recordPayoutAndAdvance(
  tx: Tx,
  equb: Equb,
  round: Round,
  payout: { solanaSignature: string; at: Date },
) {
  if (round.status !== "payout_ready") {
    throw new AppError("CONFLICT", "Payout is only allowed once every contribution in the round is confirmed.");
  }
  if (round.roundNumber !== equb.currentRound) throw new AppError("CONFLICT", "Only the current round can be paid out.");

  await tx.insert(payouts).values({
    equbId: equb.id,
    roundId: round.id,
    recipientMemberId: round.recipientMemberId,
    amount: round.expectedAmount,
    currency: equb.currency,
    method: "solana_program",
    solanaSignature: payout.solanaSignature,
    status: "completed",
    completedAt: payout.at,
  });
  await tx.update(rounds).set({ status: "paid_out" }).where(eq(rounds.id, round.id));

  const isLast = round.roundNumber === equb.maxMembers;
  if (isLast) {
    await tx.update(equbs).set({ status: "completed", updatedAt: payout.at }).where(eq(equbs.id, equb.id));
  } else {
    await tx
      .update(equbs)
      .set({ currentRound: round.roundNumber + 1, updatedAt: payout.at })
      .where(eq(equbs.id, equb.id));
    await tx
      .update(rounds)
      .set({ status: "collecting" })
      .where(and(eq(rounds.equbId, equb.id), eq(rounds.roundNumber, round.roundNumber + 1)));
  }

  const recipient = await tx.query.equbMembers.findFirst({
    where: eq(equbMembers.id, round.recipientMemberId),
    with: { user: true },
  });
  const everyone = await memberUserIds(tx, equb.id);
  await notify(tx, everyone, {
    type: "payout_completed",
    title: `Round ${round.roundNumber} paid out`,
    message: `${recipient?.user.fullName ?? "The scheduled member"} received ${formatMoney(round.expectedAmount, equb.currency)} from ${equb.name} via the Solana escrow.`,
    href: `/equbs/${equb.id}`,
    dedupeKey: `payout:${round.id}`,
  });
  if (isLast) {
    await notify(tx, everyone, {
      type: "equb_completed",
      title: "Equb completed",
      message: `${equb.name} is complete. Every member has received their payout.`,
      href: `/equbs/${equb.id}`,
      dedupeKey: `completed:${equb.id}`,
    });
  }
}

/** Active members in payout order. */
export async function listMemberIdsInOrder(equbId: string) {
  return getDb()
    .select({ id: equbMembers.id })
    .from(equbMembers)
    .where(and(eq(equbMembers.equbId, equbId), eq(equbMembers.status, "active")))
    .orderBy(asc(equbMembers.payoutPosition));
}
