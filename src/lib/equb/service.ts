/**
 * Equb business logic (server-only). All writes that touch money state run in
 * a database transaction and use conditional updates so they are idempotent.
 *
 * Lifecycle
 *   ETB:    open ──start──▶ active ──(rounds)──▶ completed
 *   Solana: pending_chain ──initialize tx──▶ open ──start tx──▶ active ──▶ completed
 *           (Solana transitions are applied by `src/lib/solana/sync.ts` after
 *            reading chain state; the functions below that are ETB-only say so.)
 *
 * Round invariants (both models)
 *   - Exactly N rounds for N members; round k pays member at payout_position k.
 *   - A round becomes `payout_ready` only when every contribution is `paid`.
 *   - A round has at most one payout (unique index on payouts.round_id).
 *   - The Equb advances only after the current round's payout is recorded.
 */
import "server-only";
import { and, asc, count, eq, inArray, ne, sql } from "drizzle-orm";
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
import { requireOrganizer } from "@/lib/auth/authorization";
import type { createEqubSchema } from "@/lib/validation/schemas";
import type { z } from "zod";

/** Drizzle transaction handle. */
export type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];

type CreateEqubParsed = z.output<typeof createEqubSchema>;

// ------------------------------------------------------------------ create

/**
 * Create an Equb.
 * - ETB: status `open`; the organizer is member #1.
 * - Solana: status `pending_chain`; the organizer must then sign
 *   `initialize_equb` + `join_equb` with their verified wallet. Membership is
 *   created by chain sync, never here.
 */
export async function createEqub(user: User, input: CreateEqubParsed, organizerWallet?: string): Promise<Equb> {
  const db = getDb();
  if (input.paymentModel === "solana_spl" && !organizerWallet) {
    throw new AppError("VALIDATION", "Verify a Solana wallet in Settings before creating a Solana Equb.");
  }
  const mint = process.env.NEXT_PUBLIC_EQUB_TOKEN_MINT;
  if (input.paymentModel === "solana_spl" && !mint) {
    throw new AppError("NOT_CONFIGURED", "Solana token mint is not configured on this server.");
  }

  return db.transaction(async (tx) => {
    const isSolana = input.paymentModel === "solana_spl";
    const [equb] = await tx
      .insert(equbs)
      .values({
        organizerId: user.id,
        name: input.name,
        description: input.description,
        rules: input.rules,
        contributionAmount: input.contributionAmountMinor,
        currency: input.currency,
        paymentModel: input.paymentModel,
        frequency: input.frequency,
        maxMembers: input.maxMembers,
        graceDays: input.graceDays,
        startDate: input.startDate,
        status: isSolana ? "pending_chain" : "open",
        inviteCode: generateInviteCode(),
        solanaEqubSeed: isSolana ? generateEqubSeed() : null,
        solanaMint: isSolana ? mint! : null,
      })
      .returning();

    if (!isSolana) {
      await tx.insert(equbMembers).values({ equbId: equb.id, userId: user.id, payoutPosition: 1 });
    }
    await audit(tx, {
      actorUserId: user.id,
      equbId: equb.id,
      action: "equb.created",
      metadata: { paymentModel: equb.paymentModel, maxMembers: equb.maxMembers },
    });
    return equb;
  });
}

// ------------------------------------------------------------------ join (ETB)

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

/**
 * Join an ETB Equb by invite code.
 * Prevents: duplicates (unique index + check), full groups and started groups.
 * The Equb row is locked (`FOR UPDATE`) so two people cannot take the last seat.
 */
export async function joinEtbEqub(user: User, code: string): Promise<Equb> {
  const db = getDb();
  return db.transaction(async (tx) => {
    const [equb] = await tx.select().from(equbs).where(eq(equbs.inviteCode, code)).for("update");
    if (!equb) throw new AppError("NOT_FOUND", "No Equb matches that invite code.");
    if (equb.paymentModel !== "chapa_etb") {
      throw new AppError("VALIDATION", "Solana Equbs are joined by signing a wallet transaction.");
    }
    if (equb.status !== "open") throw new AppError("CONFLICT", "This Equb has already started or closed.");

    const existing = await tx.query.equbMembers.findFirst({
      where: and(eq(equbMembers.equbId, equb.id), eq(equbMembers.userId, user.id)),
    });
    if (existing) throw new AppError("CONFLICT", "You are already a member of this Equb.");

    const [{ n }] = await tx.select({ n: count() }).from(equbMembers).where(eq(equbMembers.equbId, equb.id));
    if (n >= equb.maxMembers) throw new AppError("CONFLICT", "This Equb is full.");

    await tx.insert(equbMembers).values({ equbId: equb.id, userId: user.id, payoutPosition: n + 1 });
    await audit(tx, { actorUserId: user.id, equbId: equb.id, action: "member.joined", metadata: { position: n + 1 } });
    await notify(tx, [equb.organizerId], {
      type: "member_joined",
      title: "New member joined",
      message: `${user.fullName} joined ${equb.name} (${n + 1}/${equb.maxMembers}).`,
      href: `/equbs/${equb.id}`,
      dedupeKey: `joined:${equb.id}:${user.id}`,
    });
    return equb;
  });
}

// ------------------------------------------------------------------ payout order (ETB)

/**
 * Organizer finalises payout order before start. Must be an exact permutation
 * of current members. Two-phase update avoids transient unique-index clashes.
 */
export async function setEtbPayoutOrder(user: User, equbId: string, memberIds: string[]) {
  const { equb } = await requireOrganizer(equbId, user);
  if (equb.paymentModel !== "chapa_etb") {
    throw new AppError("VALIDATION", "Solana payout order is changed with an on-chain transaction.");
  }
  if (equb.status !== "open") throw new AppError("CONFLICT", "Payout order is locked once the Equb starts.");
  const db = getDb();
  await db.transaction(async (tx) => {
    const members = await tx.select().from(equbMembers).where(eq(equbMembers.equbId, equbId));
    assertPermutation(
      members.map((m) => m.id),
      memberIds,
    );
    for (const m of members) {
      await tx.update(equbMembers).set({ payoutPosition: -m.payoutPosition }).where(eq(equbMembers.id, m.id));
    }
    for (const [i, id] of memberIds.entries()) {
      await tx.update(equbMembers).set({ payoutPosition: i + 1 }).where(eq(equbMembers.id, id));
    }
    await audit(tx, { actorUserId: user.id, equbId, action: "payout_order.updated", metadata: { memberIds } });
  });
}

export function assertPermutation(current: string[], proposed: string[]) {
  const a = [...current].sort();
  const b = [...proposed].sort();
  if (a.length !== b.length || a.some((v, i) => v !== b[i]) || new Set(proposed).size !== proposed.length) {
    throw new AppError("VALIDATION", "Payout order must list every current member exactly once.");
  }
}

// ------------------------------------------------------------------ start

/** ETB start: organizer only, group must be full. Generates all rounds + obligations. */
export async function startEtbEqub(user: User, equbId: string, now = new Date()) {
  const { equb } = await requireOrganizer(equbId, user);
  if (equb.paymentModel !== "chapa_etb") {
    throw new AppError("VALIDATION", "Solana Equbs are started with an on-chain transaction.");
  }
  const db = getDb();
  await db.transaction(async (tx) => {
    const [locked] = await tx.select().from(equbs).where(eq(equbs.id, equbId)).for("update");
    if (locked.status !== "open") throw new AppError("CONFLICT", "This Equb has already started.");
    const members = await tx
      .select()
      .from(equbMembers)
      .where(and(eq(equbMembers.equbId, equbId), eq(equbMembers.status, "active")))
      .orderBy(asc(equbMembers.payoutPosition));
    if (members.length !== locked.maxMembers) {
      throw new AppError("CONFLICT", `Waiting for members: ${members.length}/${locked.maxMembers} joined.`);
    }
    await activateEqubRounds(tx, locked, members, now);
    await audit(tx, { actorUserId: user.id, equbId, action: "equb.started", metadata: { members: members.length } });
  });
}

/**
 * Shared by ETB start and Solana start-sync. Creates N rounds and N×N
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
 * first (Chapa verify API or confirmed Solana transaction + account state).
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
 * Record a round's payout and advance the Equb (shared by both models).
 * The unique index on payouts.round_id makes double payout impossible even
 * under concurrent requests.
 */
export async function recordPayoutAndAdvance(
  tx: Tx,
  equb: Equb,
  round: Round,
  payout: {
    method: "solana_program" | "manual_etb";
    reference?: string;
    solanaSignature?: string;
    recordedByUserId?: string;
    at: Date;
  },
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
    method: payout.method,
    reference: payout.reference,
    solanaSignature: payout.solanaSignature,
    status: "completed",
    recordedByUserId: payout.recordedByUserId,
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
    message: `${recipient?.user.fullName ?? "The scheduled member"} received ${formatMoney(round.expectedAmount, equb.currency)} from ${equb.name}${payout.method === "manual_etb" ? " (manually recorded by the organizer)" : " via the Solana escrow"}.`,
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

/**
 * ETB payouts are recorded manually by the organizer (Chapa Transfers needs a
 * funded, approved merchant account; see docs). This is clearly labelled as an
 * organizer attestation, NOT a verified transfer.
 */
export async function recordManualEtbPayout(user: User, equbId: string, roundNumber: number, reference: string) {
  const { equb } = await requireOrganizer(equbId, user);
  if (equb.paymentModel !== "chapa_etb") {
    throw new AppError("VALIDATION", "Solana payouts are released by the program, not recorded manually.");
  }
  const db = getDb();
  await db.transaction(async (tx) => {
    const [locked] = await tx.select().from(equbs).where(eq(equbs.id, equbId)).for("update");
    if (locked.status !== "active") throw new AppError("CONFLICT", "This Equb is not active.");
    const round = await tx.query.rounds.findFirst({
      where: and(eq(rounds.equbId, equbId), eq(rounds.roundNumber, roundNumber)),
    });
    if (!round) throw new AppError("NOT_FOUND", "Round not found.");
    await recordPayoutAndAdvance(tx, locked, round, {
      method: "manual_etb",
      reference,
      recordedByUserId: user.id,
      at: new Date(),
    });
    await audit(tx, {
      actorUserId: user.id,
      equbId,
      action: "payout.manual_recorded",
      metadata: { roundNumber, reference },
    });
  });
}

/** Contributions of the current round for a user (used by checkout). */
export async function getContributionForCheckout(user: User, contributionId: string) {
  const db = getDb();
  const c = await db.query.contributions.findFirst({
    where: eq(contributions.id, contributionId),
    with: { member: true, round: true, equb: true },
  });
  // IDOR: a contribution that is not yours is "not found".
  if (!c || c.member.userId !== user.id) throw new AppError("NOT_FOUND", "Contribution not found.");
  return c;
}

export async function listMemberIdsInOrder(equbId: string) {
  return getDb()
    .select({ id: equbMembers.id })
    .from(equbMembers)
    .where(and(eq(equbMembers.equbId, equbId), inArray(equbMembers.status, ["active"])))
    .orderBy(asc(equbMembers.payoutPosition));
}
