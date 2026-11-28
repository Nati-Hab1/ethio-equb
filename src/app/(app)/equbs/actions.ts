"use server";

/**
 * Server Actions for Equb management. Each action: authenticate (Clerk) ->
 * validate (Zod) -> authorize + mutate (service layer) -> revalidate.
 * Errors are returned as safe messages, never thrown to the client.
 */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { actionError, type ActionResult } from "@/lib/errors";
import {
  createEqub,
  joinEtbEqub,
  recordManualEtbPayout,
  setEtbPayoutOrder,
  startEtbEqub,
} from "@/lib/equb/service";
import { getMyVerifiedWallet } from "@/lib/equb/queries";
import { rateLimit } from "@/lib/rate-limit";
import {
  createEqubSchema,
  inviteCodeSchema,
  manualPayoutSchema,
  payoutOrderSchema,
  uuidSchema,
} from "@/lib/validation/schemas";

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
    const wallet = parsed.data.paymentModel === "solana_spl" ? await getMyVerifiedWallet(user.id) : undefined;
    const equb = await createEqub(user, parsed.data, wallet?.address);
    equbId = equb.id;
  } catch (e) {
    return { error: actionError(e).error };
  }
  revalidatePath("/equbs");
  redirect(`/equbs/${equbId}?created=1`);
}

export async function joinEqubAction(code: string): Promise<ActionResult<{ equbId: string }>> {
  try {
    const user = await requireUser();
    rateLimit(`join:${user.id}`, 10, 60_000);
    const equb = await joinEtbEqub(user, inviteCodeSchema.parse(code));
    revalidatePath(`/equbs/${equb.id}`);
    return { ok: true, data: { equbId: equb.id } };
  } catch (e) {
    return actionError(e);
  }
}

export async function startEqubAction(equbId: string): Promise<ActionResult> {
  try {
    const user = await requireUser();
    await startEtbEqub(user, uuidSchema.parse(equbId));
    revalidatePath(`/equbs/${equbId}`);
    return { ok: true, data: undefined };
  } catch (e) {
    return actionError(e);
  }
}

export async function setPayoutOrderAction(equbId: string, memberIds: string[]): Promise<ActionResult> {
  try {
    const user = await requireUser();
    const input = payoutOrderSchema.parse({ equbId, memberIds });
    await setEtbPayoutOrder(user, input.equbId, input.memberIds);
    revalidatePath(`/equbs/${equbId}`);
    return { ok: true, data: undefined };
  } catch (e) {
    return actionError(e);
  }
}

export async function recordManualPayoutAction(
  equbId: string,
  roundNumber: number,
  reference: string,
): Promise<ActionResult> {
  try {
    const user = await requireUser();
    const input = manualPayoutSchema.parse({ equbId, roundNumber, reference });
    await recordManualEtbPayout(user, input.equbId, input.roundNumber, input.reference);
    revalidatePath(`/equbs/${equbId}`);
    return { ok: true, data: undefined };
  } catch (e) {
    return actionError(e);
  }
}
