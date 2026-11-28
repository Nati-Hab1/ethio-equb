/**
 * Deterministic Equb insights.
 *
 * INVARIANT: every number, date and status in an insight is computed here from
 * verified database records. The AI layer may rephrase or translate these
 * facts but never computes or invents them.
 */
import { formatMoney, type Currency } from "./money";
import { isOverdue, relativeDays } from "./schedule";

export type InsightTone = "info" | "success" | "warning" | "danger";
export type Insight = { tone: InsightTone; text: string };

export type InsightInput = {
  equbName: string;
  status: "pending_chain" | "open" | "active" | "completed" | "cancelled";
  currency: Currency;
  maxMembers: number;
  memberCount: number;
  graceDays: number;
  currentRound: number;
  viewerMemberId: string | null;
  round: null | {
    roundNumber: number;
    dueDate: Date;
    status: string;
    expectedAmount: bigint;
    recipientMemberId: string;
    recipientName: string;
    contributions: { memberId: string; memberName: string; status: string; amount: bigint }[];
  };
  viewerPayoutRound: number | null;
  viewerNextPayoutDate: Date | null;
};

export function computeEqubInsights(i: InsightInput, now: Date = new Date()): Insight[] {
  const out: Insight[] = [];
  if (i.status === "pending_chain") {
    out.push({ tone: "warning", text: "Waiting for the organizer to create this Equb on Solana." });
    return out;
  }
  if (i.status === "open") {
    const missing = i.maxMembers - i.memberCount;
    out.push({
      tone: "info",
      text:
        missing > 0
          ? `${i.memberCount} of ${i.maxMembers} members have joined. ${missing} more needed before the Equb can start.`
          : `All ${i.maxMembers} members have joined. The organizer can start the Equb.`,
    });
    return out;
  }
  if (i.status === "completed") {
    out.push({ tone: "success", text: `${i.equbName} is complete: all ${i.maxMembers} rounds were paid out.` });
    return out;
  }
  if (i.status === "cancelled") {
    out.push({ tone: "danger", text: "This Equb was cancelled. Contributors of the stalled round can reclaim their deposit." });
    return out;
  }
  const r = i.round;
  if (!r) return out;

  const paid = r.contributions.filter((c) => c.status === "paid");
  const unpaid = r.contributions.filter((c) => c.status !== "paid");
  out.push({
    tone: unpaid.length === 0 ? "success" : "info",
    text: `${paid.length} out of ${r.contributions.length} members have contributed to round ${r.roundNumber}.`,
  });

  if (unpaid.length === 0) {
    out.push({
      tone: "success",
      text: `Round ${r.roundNumber} is fully funded. ${r.recipientName} can now receive ${formatMoney(r.expectedAmount, i.currency)}.`,
    });
  } else {
    const overdue = isOverdue(r.dueDate, i.graceDays, now);
    out.push({
      tone: overdue ? "danger" : "warning",
      text: `${unpaid.length} contribution${unpaid.length > 1 ? "s" : ""} remain${unpaid.length > 1 ? "" : "s"} outstanding before the payout to ${r.recipientName} can be released${overdue ? ` — the round is overdue (due ${relativeDays(r.dueDate, now)})` : ` (due ${relativeDays(r.dueDate, now)})`}.`,
    });
  }

  if (i.viewerMemberId) {
    const mine = r.contributions.find((c) => c.memberId === i.viewerMemberId);
    if (mine && mine.status !== "paid") {
      out.push({
        tone: isOverdue(r.dueDate, i.graceDays, now) ? "danger" : "warning",
        text: `Your round ${r.roundNumber} contribution of ${formatMoney(mine.amount, i.currency)} is due ${relativeDays(r.dueDate, now)}.`,
      });
    } else if (mine) {
      out.push({ tone: "success", text: `You have paid your round ${r.roundNumber} contribution.` });
    }
    if (i.viewerPayoutRound !== null) {
      if (i.viewerPayoutRound === r.roundNumber) {
        out.push({ tone: "info", text: "You are this round's payout recipient." });
      } else if (i.viewerPayoutRound > r.roundNumber && i.viewerNextPayoutDate) {
        out.push({
          tone: "info",
          text: `Your payout is scheduled for round ${i.viewerPayoutRound}, estimated ${i.viewerNextPayoutDate.toLocaleDateString("en-GB", { timeZone: "Africa/Addis_Ababa", day: "numeric", month: "short", year: "numeric" })}.`,
        });
      } else if (i.viewerPayoutRound < r.roundNumber) {
        out.push({
          tone: "info",
          text: "You have already received your payout. Your remaining contributions fund the other members' payouts.",
        });
      }
    }
  }
  return out;
}
