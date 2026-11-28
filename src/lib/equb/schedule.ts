/**
 * Deterministic Equb schedule calculations (pure functions, unit-tested).
 *
 * One round per member: an Equb with N members runs N rounds, and the member at
 * payout position k receives the pot in round k.
 */

export type Frequency = "weekly" | "biweekly" | "monthly";

export const FREQUENCY_LABEL: Record<Frequency, string> = {
  weekly: "Weekly",
  biweekly: "Every two weeks",
  monthly: "Monthly",
};

/** Seconds per period used by the Solana program (calendar months are approximated as 30 days on-chain). */
export const FREQUENCY_SECONDS: Record<Frequency, number> = {
  weekly: 7 * 86_400,
  biweekly: 14 * 86_400,
  monthly: 30 * 86_400,
};

/** Start of round `roundNumber` (1-based). Monthly uses calendar months, clamped to month end. */
export function roundStartDate(start: Date, frequency: Frequency, roundNumber: number): Date {
  const offset = roundNumber - 1;
  const d = new Date(start.getTime());
  if (frequency === "monthly") {
    const day = d.getUTCDate();
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() + offset);
    const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
    d.setUTCDate(Math.min(day, lastDay));
    return d;
  }
  const days = frequency === "weekly" ? 7 : 14;
  d.setUTCDate(d.getUTCDate() + days * offset);
  return d;
}

/** A round's contributions are due when the next round would start. */
export function roundDueDate(start: Date, frequency: Frequency, roundNumber: number): Date {
  return roundStartDate(start, frequency, roundNumber + 1);
}

export type ScheduledRound = {
  roundNumber: number;
  startDate: Date;
  dueDate: Date;
};

export function buildSchedule(start: Date, frequency: Frequency, memberCount: number): ScheduledRound[] {
  return Array.from({ length: memberCount }, (_, i) => ({
    roundNumber: i + 1,
    startDate: roundStartDate(start, frequency, i + 1),
    dueDate: roundDueDate(start, frequency, i + 1),
  }));
}

/** Contribution is overdue only after its due date plus the grace period. */
export function isOverdue(dueDate: Date, graceDays: number, now: Date = new Date()): boolean {
  return now.getTime() > dueDate.getTime() + graceDays * 86_400_000;
}

export function daysUntil(date: Date, now: Date = new Date()): number {
  return Math.ceil((date.getTime() - now.getTime()) / 86_400_000);
}

/** Readable "in 3 days" / "2 days ago" / "today". */
export function relativeDays(date: Date, now: Date = new Date()): string {
  const d = daysUntil(date, now);
  if (d === 0) return "today";
  if (d === 1) return "tomorrow";
  if (d > 1) return `in ${d} days`;
  if (d === -1) return "yesterday";
  return `${-d} days ago`;
}
