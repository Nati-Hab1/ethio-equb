/**
 * Authentication (who are you?) — Clerk is the identity provider.
 *
 * Every server entry point calls `requireUser()` (pages / actions) or
 * `requireApiUser()` (route handlers). Both resolve the Clerk session on the
 * server, then upsert a matching row in `users` so the rest of the app can use
 * our own UUIDs as foreign keys. Clerk session tokens are never read client-side
 * for authorization decisions.
 */
import "server-only";
import { auth, currentUser } from "@clerk/nextjs/server";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db/client";
import { users, type User } from "@/lib/db/schema";
import { AppError } from "@/lib/errors";

/** Load (or lazily create) the local user row for the signed-in Clerk user. */
async function syncUser(clerkUserId: string): Promise<User> {
  const db = getDb();
  const existing = await db.query.users.findFirst({ where: eq(users.clerkUserId, clerkUserId) });
  if (existing) return existing;

  const cu = await currentUser();
  if (!cu || cu.id !== clerkUserId) throw new AppError("UNAUTHENTICATED", "Please sign in.");
  const email = cu.primaryEmailAddress?.emailAddress ?? cu.emailAddresses[0]?.emailAddress ?? "";
  const fullName =
    [cu.firstName, cu.lastName].filter(Boolean).join(" ") || cu.username || email.split("@")[0] || "Equb member";

  const [row] = await db
    .insert(users)
    .values({ clerkUserId, email, fullName, imageUrl: cu.imageUrl })
    // Two concurrent first requests: second one just reads the row.
    .onConflictDoUpdate({ target: users.clerkUserId, set: { updatedAt: new Date() } })
    .returning();
  return row;
}

/** For Server Components and Server Actions. Redirects to sign-in when signed out. */
export async function requireUser(): Promise<User> {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");
  return syncUser(userId);
}

/** For Route Handlers. Throws a 401 AppError instead of redirecting. */
export async function requireApiUser(): Promise<User> {
  const { userId } = await auth();
  if (!userId) throw new AppError("UNAUTHENTICATED", "Please sign in.");
  return syncUser(userId);
}

/** Refresh profile fields from Clerk (called from Settings). */
export async function refreshUserProfile(user: User): Promise<User> {
  const cu = await currentUser();
  if (!cu) return user;
  const email = cu.primaryEmailAddress?.emailAddress ?? user.email;
  const fullName = [cu.firstName, cu.lastName].filter(Boolean).join(" ") || user.fullName;
  const [row] = await getDb()
    .update(users)
    .set({ email, fullName, imageUrl: cu.imageUrl, updatedAt: new Date() })
    .where(eq(users.id, user.id))
    .returning();
  return row;
}
