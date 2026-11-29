"use server";

/**
 * Server Action for creating an Equb: authenticate (Clerk) -> validate (Zod)
 * -> create in `pending_chain` (service layer) -> redirect.
 * Everything after creation (initialize, join, order, start, contribute,
 * payout) is a wallet-signed Solana transaction mirrored by
 * `/api/solana/sync`, so there are no other mutating actions here.
 */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { actionError } from "@/lib/errors";
import { createEqub } from "@/lib/equb/service";
import { getMyVerifiedWallet } from "@/lib/equb/queries";
import { rateLimit } from "@/lib/rate-limit";
import { createEqubSchema } from "@/lib/validation/schemas";

export type CreateEqubState = { error?: string; fieldErrors?: Record<string, string[]> };

export async function createEqubAction(_prev: CreateEqubState, formData: FormData): Promise<CreateEqubState> {
  let equbId: string;
  try {
    const user = await requireUser();
    rateLimit(`create:${user.id}`, 10, 60_000);
    const parsed = createEqubSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) {
      const fieldErrors: Record<string, string[]> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        (fieldErrors[key] ??= []).push(issue.message);
      }
      return { error: "Please fix the highlighted fields.", fieldErrors };
    }
    const wallet = await getMyVerifiedWallet(user.id);
    const equb = await createEqub(user, parsed.data, wallet?.address);
    equbId = equb.id;
  } catch (e) {
    return { error: actionError(e).error };
  }
  revalidatePath("/equbs");
  redirect(`/equbs/${equbId}?created=1`);
}
