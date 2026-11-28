"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { notifications } from "@/lib/db/schema";

/** Marks only the CURRENT user's notifications as read (userId filter prevents IDOR). */
export async function markAllReadAction() {
  const user = await requireUser();
  await getDb().update(notifications).set({ read: true }).where(and(eq(notifications.userId, user.id), eq(notifications.read, false)));
  revalidatePath("/", "layout");
}
