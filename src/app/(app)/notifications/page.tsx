import Link from "next/link";
import { Bell } from "lucide-react";
import PageHeader from "@/components/layout/PageHeader";
import { EmptyState, formatDate } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { listNotifications } from "@/lib/equb/queries";
import { markAllReadAction } from "./actions";

export const metadata = { title: "Notifications" };

const dot: Record<string, string> = {
  contribution_overdue: "bg-[var(--eq-danger)]",
  payment_failed: "bg-[var(--eq-danger)]",
  contribution_due: "bg-[var(--eq-warning)]",
  payout_upcoming: "bg-[var(--eq-gold)]",
};

export default async function NotificationsPage() {
  const user = await requireUser();
  const items = await listNotifications(user.id);
  const unread = items.filter((n) => !n.read).length;
  return (
    <>
      <PageHeader
        title="Notifications"
        subtitle="In-app reminders and updates. Due-date reminders are created when you open the app (no background scheduler in this prototype)."
        actions={unread > 0 ? <form action={markAllReadAction}><button className="btn btn-outline" type="submit">Mark all as read</button></form> : null}
      />
      <div className="card">
        {items.length === 0 ? (
          <EmptyState icon={Bell} title="You're all caught up" text="Payment confirmations, reminders and payout updates will show up here." />
        ) : (
          <ul className="m-0 list-none divide-y divide-[var(--eq-border)] p-0">
            {items.map((n) => (
              <li key={n.id} className={`flex gap-3 px-5 py-3.5 ${n.read ? "" : "bg-[#fbfaf6]"}`}>
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${dot[n.type] ?? "bg-[var(--eq-primary)]"} ${n.read ? "opacity-30" : ""}`} aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="m-0 text-[0.8125rem] font-medium text-[var(--eq-heading)]">{n.title}{!n.read && <span className="sr-only"> (unread)</span>}</p>
                  <p className="m-0 mt-0.5 text-[0.8125rem] text-[var(--eq-text)]">{n.message}</p>
                  <p className="m-0 mt-1 text-[0.6875rem] text-[var(--eq-muted)]">{formatDate(n.createdAt, true)}{n.href && <> · <Link href={n.href} className="text-[var(--eq-primary)]">Open</Link></>}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
