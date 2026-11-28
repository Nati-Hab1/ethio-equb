/** POST /api/payments/chapa/verify { txRef } — payer-initiated reconciliation ("Check status"). */
import { z } from "zod";
import { requireApiUser } from "@/lib/auth/session";
import { AppError, errorResponse } from "@/lib/errors";
import { rateLimit } from "@/lib/rate-limit";
import { getPaymentForUser, verifyAndSettlePayment } from "@/lib/payments/chapa/service";
import { txRefSchema } from "@/lib/validation/schemas";

export async function POST(req: Request) {
  try {
    const user = await requireApiUser();
    rateLimit(`chapa-verify:${user.id}`, 20, 60_000);
    const parsed = z.object({ txRef: txRefSchema }).safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new AppError("VALIDATION", "Invalid reference.");
    // Ownership check: you can only reconcile your own payments.
    if (!(await getPaymentForUser(user, parsed.data.txRef))) throw new AppError("NOT_FOUND", "Payment not found.");
    const result = await verifyAndSettlePayment(parsed.data.txRef);
    return Response.json(result);
  } catch (err) {
    return errorResponse(err);
  }
}
