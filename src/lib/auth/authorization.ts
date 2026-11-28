/**
 * Authorization (what may you do?) — roles are PER EQUB, not global.
 *
 * - organizer: `equbs.organizer_id === user.id`
 * - member:    an active row in `equb_members` for (equb, user)
 *
 * IDOR protection: a user who is neither organizer nor member gets NOT_FOUND
 * (not FORBIDDEN), so Equb ids cannot be probed. The only way to see a private
 * Equb you are not in is the invite-code preview (`getInvitePreview`).
 */
import "server-only";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { equbMembers, equbs, type Equb, type EqubMember, type User } from "@/lib/db/schema";
import { AppError } from "@/lib/errors";

export type EqubAccess = {
  equb: Equb;
  membership: EqubMember | null;
  isOrganizer: boolean;
  isMember: boolean;
};

export async function getEqubAccess(equbId: string, user: User): Promise<EqubAccess> {
  const db = getDb();
  const equb = await db.query.equbs.findFirst({ where: eq(equbs.id, equbId) });
  if (!equb) throw new AppError("NOT_FOUND", "Equb not found.");
  const membership =
    (await db.query.equbMembers.findFirst({
      where: and(eq(equbMembers.equbId, equbId), eq(equbMembers.userId, user.id), eq(equbMembers.status, "active")),
    })) ?? null;
  const isOrganizer = equb.organizerId === user.id;
  if (!isOrganizer && !membership) throw new AppError("NOT_FOUND", "Equb not found.");
  return { equb, membership, isOrganizer, isMember: !!membership };
}

export async function requireOrganizer(equbId: string, user: User): Promise<EqubAccess> {
  const access = await getEqubAccess(equbId, user);
  if (!access.isOrganizer) throw new AppError("FORBIDDEN", "Only the organizer can do this.");
  return access;
}
