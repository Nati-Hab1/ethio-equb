/**
 * Read models for pages. Every function takes the authenticated `User` and
 * only returns rows that user is entitled to see (their memberships, their
 * payments, Equbs they organise or belong to).
 */
import "server-only";
import { and, asc, desc, eq, inArray, or } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import {
  contributions,
  equbMembers,
  equbs,
  notifications,
  payments,
  payouts,
  rounds,
  wallets,
  type User,
} from "@/lib/db/schema";
import { getEqubAccess } from "@/lib/auth/authorization";
import { computeEqubInsights, type InsightInput } from "./insights";
import type { Currency } from "./money";

export type Role = "organizer" | "member" | "organizer+member";

/** Ids of every Equb the user organises or belongs to. */
async function myEqubIds(userId: string): Promise<string[]> {
  const db = getDb();
  const rows = await db
    .selectDistinct({ id: equbs.id })
    .from(equbs)
    .leftJoin(equbMembers, and(eq(equbMembers.equbId, equbs.id), eq(equbMembers.userId, userId)))
    .where(or(eq(equbs.organizerId, userId), eq(equbMembers.userId, userId)));
  return rows.map((r) => r.id);
}

export async function listMyEqubs(user: User) {
  const ids = await myEqubIds(user.id);
  if (ids.length === 0) return [];
  const db = getDb();
  const rows = await db.query.equbs.findMany({
    where: inArray(equbs.id, ids),
    with: {
      members: true,
      rounds: { with: { contributions: true }, orderBy: asc(rounds.roundNumber) },
    },
    orderBy: desc(equbs.createdAt),
  });
  return rows.map((e) => {
    const mine = e.members.find((m) => m.userId === user.id && m.status === "active");
    const isOrganizer = e.organizerId === user.id;
    const current = e.rounds.find((r) => r.roundNumber === e.currentRound);
    const paidThisRound = current?.contributions.filter((c) => c.status === "paid").length ?? 0;
    return {
      id: e.id,
      name: e.name,
      status: e.status,
      currency: e.currency as Currency,
      paymentModel: e.paymentModel,
      frequency: e.frequency,
      contributionAmount: e.contributionAmount,
      maxMembers: e.maxMembers,
      memberCount: e.members.filter((m) => m.status === "active").length,
      currentRound: e.currentRound,
      paidThisRound,
      myPayoutPosition: mine?.payoutPosition ?? null,
      role: (isOrganizer && mine ? "organizer+member" : isOrganizer ? "organizer" : "member") as Role,
      isDemo: e.isDemo,
      nextDue: current?.dueDate ?? null,
    };
  });
}

export async function getEqubDetail(equbId: string, user: User) {
  const access = await getEqubAccess(equbId, user);
  const db = getDb();
  const equb = await db.query.equbs.findFirst({
    where: eq(equbs.id, equbId),
    with: {
      organizer: true,
      members: { with: { user: true }, orderBy: asc(equbMembers.payoutPosition) },
      rounds: {
        orderBy: asc(rounds.roundNumber),
        with: {
          contributions: { with: { payments: { orderBy: desc(payments.createdAt) } } },
          payout: true,
        },
      },
    },
  });
  if (!equb) throw new Error("unreachable: access check passed");

  const activeMembers = equb.members.filter((m) => m.status === "active");
  const memberName = (id: string) => activeMembers.find((m) => m.id === id)?.user.fullName ?? "Member";
  const current = equb.rounds.find((r) => r.roundNumber === equb.currentRound) ?? null;
  const viewerMember = access.membership;
  const viewerRound = viewerMember ? equb.rounds.find((r) => r.roundNumber === viewerMember.payoutPosition) : null;

  const insightInput: InsightInput = {
    equbName: equb.name,
    status: equb.status,
    currency: equb.currency,
    maxMembers: equb.maxMembers,
    memberCount: activeMembers.length,
    graceDays: equb.graceDays,
    currentRound: equb.currentRound,
    viewerMemberId: viewerMember?.id ?? null,
    round: current
      ? {
          roundNumber: current.roundNumber,
          dueDate: current.dueDate,
          status: current.status,
          expectedAmount: current.expectedAmount,
          recipientMemberId: current.recipientMemberId,
          recipientName: memberName(current.recipientMemberId),
          contributions: current.contributions.map((c) => ({
            memberId: c.memberId,
            memberName: memberName(c.memberId),
            status: c.status,
            amount: c.amount,
          })),
        }
      : null,
    viewerPayoutRound: viewerMember?.payoutPosition ?? null,
    viewerNextPayoutDate: viewerRound?.dueDate ?? null,
  };

  // Verified wallet addresses of members (Solana Equbs show them; never private keys).
  const memberWallets = await db
    .select({ userId: wallets.userId, address: wallets.address })
    .from(wallets)
    .where(
      and(
        inArray(
          wallets.userId,
          activeMembers.map((m) => m.userId).concat(equb.organizerId),
        ),
        eq(wallets.verified, true),
      ),
    );

  return {
    access,
    equb,
    activeMembers,
    currentRound: current,
    insights: computeEqubInsights(insightInput),
    insightInput,
    memberWallets,
  };
}

/** Dashboard aggregates. Amounts are grouped BY CURRENCY, never summed across currencies. */
export async function getDashboard(user: User) {
  const db = getDb();
  const list = await listMyEqubs(user);

  const myContributions = await db
    .select({
      id: contributions.id,
      amount: contributions.amount,
      currency: contributions.currency,
      status: contributions.status,
      dueDate: contributions.dueDate,
      paidAt: contributions.paidAt,
      equbId: equbs.id,
      equbName: equbs.name,
      equbStatus: equbs.status,
      graceDays: equbs.graceDays,
      paymentModel: equbs.paymentModel,
      roundNumber: rounds.roundNumber,
      currentRound: equbs.currentRound,
    })
    .from(contributions)
    .innerJoin(equbMembers, eq(contributions.memberId, equbMembers.id))
    .innerJoin(equbs, eq(contributions.equbId, equbs.id))
    .innerJoin(rounds, eq(contributions.roundId, rounds.id))
    .where(eq(equbMembers.userId, user.id))
    .orderBy(asc(contributions.dueDate));

  const totals: Record<Currency, bigint> = { ETB: 0n, EQUSD: 0n };
  for (const c of myContributions) if (c.status === "paid") totals[c.currency] += c.amount;

  const upcoming = myContributions.filter(
    (c) => c.status !== "paid" && c.equbStatus === "active" && c.roundNumber === c.currentRound,
  );

  const myRounds = await db
    .select({
      roundId: rounds.id,
      roundNumber: rounds.roundNumber,
      dueDate: rounds.dueDate,
      expectedAmount: rounds.expectedAmount,
      status: rounds.status,
      equbId: equbs.id,
      equbName: equbs.name,
      currency: equbs.currency,
    })
    .from(rounds)
    .innerJoin(equbMembers, eq(rounds.recipientMemberId, equbMembers.id))
    .innerJoin(equbs, eq(rounds.equbId, equbs.id))
    .where(and(eq(equbMembers.userId, user.id), inArray(equbs.status, ["active"])))
    .orderBy(asc(rounds.dueDate));
  const upcomingPayouts = myRounds.filter((r) => r.status !== "paid_out" && r.status !== "refunded");

  // Monthly paid contributions per currency for the chart (last 6 months).
  const months: { key: string; label: string; ETB: bigint; EQUSD: bigint }[] = [];
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    months.push({
      key: `${d.getUTCFullYear()}-${d.getUTCMonth()}`,
      label: d.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" }),
      ETB: 0n,
      EQUSD: 0n,
    });
  }
  for (const c of myContributions) {
    if (c.status !== "paid" || !c.paidAt) continue;
    const key = `${c.paidAt.getUTCFullYear()}-${c.paidAt.getUTCMonth()}`;
    const m = months.find((x) => x.key === key);
    if (m) m[c.currency] += c.amount;
  }

  const recent = await getTransactions(user, 6);
  const unread = await db
    .select({ id: notifications.id })
    .from(notifications)
    .where(and(eq(notifications.userId, user.id), eq(notifications.read, false)));

  return {
    equbs: list,
    activeCount: list.filter((e) => e.status === "active").length,
    completedCount: list.filter((e) => e.status === "completed").length,
    openCount: list.filter((e) => e.status === "open" || e.status === "pending_chain").length,
    totals,
    upcoming,
    upcomingPayouts,
    months,
    recent,
    unreadCount: unread.length,
  };
}

export type TransactionRow = {
  id: string;
  kind: "contribution" | "payout";
  equbId: string;
  equbName: string;
  roundNumber: number;
  amount: bigint;
  currency: Currency;
  provider: "chapa" | "solana" | "manual";
  status: string;
  reference: string | null;
  providerReference: string | null;
  solanaSignature: string | null;
  paymentMethod: string | null;
  createdAt: Date;
  verifiedAt: Date | null;
  isDemo: boolean;
};

/** The user's own payments plus payouts they received. */
export async function getTransactions(user: User, limit = 100): Promise<TransactionRow[]> {
  const db = getDb();
  const pay = await db
    .select({
      id: payments.id,
      equbId: equbs.id,
      equbName: equbs.name,
      roundNumber: rounds.roundNumber,
      amount: payments.amount,
      currency: payments.currency,
      provider: payments.provider,
      status: payments.status,
      txRef: payments.txRef,
      providerReference: payments.providerReference,
      solanaSignature: payments.solanaSignature,
      paymentMethod: payments.paymentMethod,
      createdAt: payments.createdAt,
      verifiedAt: payments.verifiedAt,
      isDemo: equbs.isDemo,
    })
    .from(payments)
    .innerJoin(contributions, eq(payments.contributionId, contributions.id))
    .innerJoin(rounds, eq(contributions.roundId, rounds.id))
    .innerJoin(equbs, eq(contributions.equbId, equbs.id))
    .where(eq(payments.userId, user.id))
    .orderBy(desc(payments.createdAt))
    .limit(limit);

  const outs = await db
    .select({
      id: payouts.id,
      equbId: equbs.id,
      equbName: equbs.name,
      roundNumber: rounds.roundNumber,
      amount: payouts.amount,
      currency: payouts.currency,
      method: payouts.method,
      status: payouts.status,
      reference: payouts.reference,
      solanaSignature: payouts.solanaSignature,
      createdAt: payouts.createdAt,
      completedAt: payouts.completedAt,
      isDemo: equbs.isDemo,
    })
    .from(payouts)
    .innerJoin(equbMembers, eq(payouts.recipientMemberId, equbMembers.id))
    .innerJoin(rounds, eq(payouts.roundId, rounds.id))
    .innerJoin(equbs, eq(payouts.equbId, equbs.id))
    .where(eq(equbMembers.userId, user.id))
    .orderBy(desc(payouts.createdAt))
    .limit(limit);

  const rows: TransactionRow[] = [
    ...pay.map((p) => ({
      id: p.id,
      kind: "contribution" as const,
      equbId: p.equbId,
      equbName: p.equbName,
      roundNumber: p.roundNumber,
      amount: p.amount,
      currency: p.currency,
      provider: p.provider,
      status: p.status,
      reference: p.provider === "chapa" ? p.txRef : null,
      providerReference: p.providerReference,
      solanaSignature: p.solanaSignature,
      paymentMethod: p.paymentMethod,
      createdAt: p.createdAt,
      verifiedAt: p.verifiedAt,
      isDemo: p.isDemo,
    })),
    ...outs.map((o) => ({
      id: o.id,
      kind: "payout" as const,
      equbId: o.equbId,
      equbName: o.equbName,
      roundNumber: o.roundNumber,
      amount: o.amount,
      currency: o.currency,
      provider: (o.method === "solana_program" ? "solana" : "manual") as "solana" | "manual",
      status: o.status,
      reference: o.reference,
      providerReference: null,
      solanaSignature: o.solanaSignature,
      paymentMethod: o.method,
      createdAt: o.createdAt,
      verifiedAt: o.completedAt,
      isDemo: o.isDemo,
    })),
  ];
  return rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, limit);
}

export async function getMyVerifiedWallet(userId: string) {
  return getDb().query.wallets.findFirst({
    where: and(eq(wallets.userId, userId), eq(wallets.verified, true)),
    orderBy: desc(wallets.verifiedAt),
  });
}

export async function listNotifications(userId: string) {
  return getDb().query.notifications.findMany({
    where: eq(notifications.userId, userId),
    orderBy: desc(notifications.createdAt),
    limit: 100,
  });
}
