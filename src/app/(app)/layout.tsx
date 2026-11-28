import { and, eq } from "drizzle-orm";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { notifications } from "@/lib/db/schema";
import { generateDueReminders } from "@/lib/notifications/service";

export const dynamic = "force-dynamic";

/** Every page in this group requires a signed-in user (synced to Neon on first visit). */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const db = getDb();
  // Lazy reminders: created on visit (idempotent), no background scheduler.
  await generateDueReminders(db, user.id);
  const unread = await db.$count(notifications, and(eq(notifications.userId, user.id), eq(notifications.read, false)));
  return <DashboardLayout unreadCount={unread}>{children}</DashboardLayout>;
}
