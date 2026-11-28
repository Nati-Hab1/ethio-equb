/**
 * The ONLY data the AI ever sees. Each function:
 *   - takes the authenticated server-side `User` (never an id from the model),
 *   - re-uses the same authorization checks as the UI (`getEqubAccess`),
 *   - returns a minimised, read-only snapshot with amounts already formatted by
 *     deterministic code.
 *
 * Excluded on purpose: emails, Clerk ids, other members' wallet addresses,
 * Chapa references/checkout URLs, any keys. Other members appear by first name only.
 * User-generated text (Equb names/descriptions/rules) is wrapped as data and
 * labelled untrusted so it cannot act as instructions to the model.
 */
import "server-only";
import { getEqubDetail, getTransactions, listMyEqubs } from "@/lib/equb/queries";
import { formatMoney, type Currency } from "@/lib/equb/money";
import { FREQUENCY_LABEL, relativeDays, isOverdue } from "@/lib/equb/schedule";
import type { User } from "@/lib/db/schema";
import { formatDate } from "@/lib/format";

const firstName = (full: string) => full.split(" ")[0] ?? "Member";
const untrusted = (s: string) => `<<user_text>>${s.slice(0, 500)}<</user_text>>`;

export async function aiListMyEqubs(user: User) {
  const list = await listMyEqubs(user);
  return list.map((e) => ({
    equbId: e.id,
    name: untrusted(e.name),
    status: e.status,
    role: e.role,
    paymentModel: e.paymentModel === "solana_spl" ? "Solana on-chain escrow (EQUSD devnet token)" : "Chapa ETB (off-chain ledger)",
    contribution: formatMoney(e.contributionAmount, e.currency as Currency),
    frequency: FREQUENCY_LABEL[e.frequency],
    members: `${e.memberCount}/${e.maxMembers}`,
    currentRound: e.currentRound,
    paidThisRound: e.status === "active" ? `${e.paidThisRound}/${e.memberCount}` : null,
    myPayoutRound: e.myPayoutPosition,
    isDemoData: e.isDemo,
  }));
}

export async function aiEqubStatus(user: User, equbId: string) {
  // Throws NOT_FOUND for Equbs the user is not part of (prompt-injection safe:
  // the model can ask for any id, authorization still applies).
  const d = await getEqubDetail(equbId, user);
  const cur = d.currentRound;
  const name = (memberId: string) => firstName(d.activeMembers.find((m) => m.id === memberId)?.user.fullName ?? "Member");
  return {
    name: untrusted(d.equb.name),
    description: untrusted(d.equb.description),
    rules: untrusted(d.equb.rules),
    status: d.equb.status,
    yourRole: d.access.isOrganizer ? (d.access.isMember ? "organizer and member" : "organizer") : "member",
    paymentModel: d.equb.paymentModel,
    contribution: formatMoney(d.equb.contributionAmount, d.equb.currency),
    potPerRound: cur ? formatMoney(cur.expectedAmount, d.equb.currency) : null,
    frequency: FREQUENCY_LABEL[d.equb.frequency],
    gracePeriodDays: d.equb.graceDays,
    totalRounds: d.equb.maxMembers,
    currentRound: d.equb.currentRound,
    currentRoundDetail: cur
      ? {
          due: formatDate(cur.dueDate),
          dueRelative: relativeDays(cur.dueDate),
          overdue: isOverdue(cur.dueDate, d.equb.graceDays),
          status: cur.status,
          recipient: name(cur.recipientMemberId),
          contributions: cur.contributions.map((c) => ({ member: name(c.memberId), status: c.status })),
        }
      : null,
    payoutSchedule: d.equb.rounds.map((r) => ({
      round: r.roundNumber,
      recipient: name(r.recipientMemberId),
      estimatedDate: formatDate(r.dueDate),
      status: r.status,
      payout: r.payout
        ? { method: r.payout.method, verifiedOnChain: r.payout.method === "solana_program", signature: r.payout.solanaSignature }
        : null,
    })),
    deterministicInsights: d.insights.map((i) => i.text),
  };
}

export async function aiMyTransactions(user: User) {
  const rows = await getTransactions(user, 30);
  return rows.map((t) => ({
    type: t.kind,
    equb: untrusted(t.equbName),
    round: t.roundNumber,
    amount: formatMoney(t.amount, t.currency),
    provider: t.provider,
    status: t.status,
    date: formatDate(t.createdAt, true),
    solanaSignature: t.solanaSignature, // public on-chain data
    isDemoData: t.isDemo,
  }));
}

/** Only signatures that appear in the user's own records can be explained. */
export async function aiExplainTransaction(user: User, signature: string) {
  const rows = await getTransactions(user, 200);
  const match = rows.find((r) => r.solanaSignature === signature);
  if (!match) return { found: false, note: "This signature is not in your Equb records, so it cannot be explained here." };
  return {
    found: true,
    type: match.kind === "contribution" ? "contribute instruction (member -> program vault)" : "release_payout instruction (program vault -> scheduled recipient)",
    equb: untrusted(match.equbName),
    round: match.roundNumber,
    amount: formatMoney(match.amount, match.currency),
    status: match.status,
    network: "Solana devnet",
    whatItProves:
      match.kind === "contribution"
        ? "The program accepted exactly the required amount of the Equb's token mint into its PDA-owned vault for this round."
        : "The program paid the full round pot from its vault to the member scheduled for this round, after every member contributed.",
  };
}

/** Deterministic affordability check; the AI only explains the result. */
export function budgetFit(monthlyBudgetEtb: number, contributionEtb: number, frequency: "weekly" | "biweekly" | "monthly") {
  const perMonth = frequency === "weekly" ? contributionEtb * (52 / 12) : frequency === "biweekly" ? contributionEtb * (26 / 12) : contributionEtb;
  const share = monthlyBudgetEtb > 0 ? perMonth / monthlyBudgetEtb : Infinity;
  return {
    monthlyEquivalentEtb: Math.round(perMonth * 100) / 100,
    shareOfBudgetPercent: Number.isFinite(share) ? Math.round(share * 1000) / 10 : null,
    fits: share <= 1,
    note: "Estimate only. Weekly = 52/12 payments per month, biweekly = 26/12.",
  };
}
