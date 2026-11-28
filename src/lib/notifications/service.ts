/**
 * In-app notifications and the audit log.
 *
 * Every notification carries a `dedupeKey`; the unique index
 * (user_id, dedupe_key) makes all writes idempotent, so webhook retries or
 * repeated page loads never produce duplicate messages.
 *
 * Reminders are generated LAZILY (`generateDueReminders`) when a user opens
 * the app. There is no background scheduler in this MVP.
 */
import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { auditLogs, contributions, equbMembers, equbs, notifications } from "@/lib/db/schema";
import { formatMoney } from "@/lib/equb/money";
import { daysUntil, isOverdue, relativeDays } from "@/lib/equb/schedule";

type Tx = Pick<Database, "insert" | "select" | "update" | "query">;

export type NotificationType =
  | "contribution_due"
  | "contribution_overdue"
  | "payment_success"
  | "payment_failed"
  | "member_joined"
  | "equb_started"
  | "round_complete"
  | "payout_upcoming"
  | "payout_completed"
  | "equb_completed";

export async function notify(
  db: Tx,
  userIds: string[],
  n: { type: NotificationType; title: string; message: string; href?: string; dedupeKey: string },
) {
  if (userIds.length === 0) return;
  await db
    .insert(notifications)
    .values(userIds.map((userId) => ({ userId, ...n })))
    .onConflictDoNothing();
}

export async function audit(
  db: Tx,
  entry: { actorUserId: string | null; equbId: string | null; action: string; metadata?: Record<string, unknown> },
) {
  await db.insert(auditLogs).values({ ...entry, metadata: entry.metadata ?? {} });
}

/** Active member user ids of an Equb (for fan-out notifications). */
export async function memberUserIds(db: Tx, equbId: string): Promise<string[]> {
  const rows = await db
    .select({ userId: equbMembers.userId })
    .from(equbMembers)
    .where(and(eq(equbMembers.equbId, equbId), eq(equbMembers.status, "active")));
  return rows.map((r) => r.userId);
}

/**
 * Create "due soon" (<= 3 days) and "overdue" reminders for the user's unpaid
 * contributions in active Equbs. Safe to call on every page load.
 */
export async function generateDueReminders(db: Database, userId: string, now = new Date()) {
  const rows = await db
    .select({
      contributionId: contributions.id,
      dueDate: contributions.dueDate,
      amount: contributions.amount,
      currency: contributions.currency,
      equbId: equbs.id,
      equbName: equbs.name,
      graceDays: equbs.graceDays,
    })
    .from(contributions)
    .innerJoin(equbMembers, eq(contributions.memberId, equbMembers.id))
    .innerJoin(equbs, eq(contributions.equbId, equbs.id))
    .where(
      and(
        eq(equbMembers.userId, userId),
        inArray(contributions.status, ["unpaid"]),
        eq(equbs.status, "active"),
      ),
    );

  for (const r of rows) {
    const href = `/equbs/${r.equbId}`;
    if (isOverdue(r.dueDate, r.graceDays, now)) {
      await notify(db, [userId], {
        type: "contribution_overdue",
        title: "Contribution overdue",
        message: `Your ${formatMoney(r.amount, r.currency)} contribution to ${r.equbName} was due ${relativeDays(r.dueDate, now)}.`,
        href,
        dedupeKey: `overdue:${r.contributionId}`,
      });
    } else if (daysUntil(r.dueDate, now) <= 3) {
      await notify(db, [userId], {
        type: "contribution_due",
        title: "Contribution due soon",
        message: `${formatMoney(r.amount, r.currency)} for ${r.equbName} is due ${relativeDays(r.dueDate, now)}.`,
        href,
        dedupeKey: `due:${r.contributionId}`,
      });
    }
  }
}
