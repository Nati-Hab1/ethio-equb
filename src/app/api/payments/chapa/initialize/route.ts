/** POST /api/payments/chapa/initialize { contributionId } -> { checkoutUrl, txRef } */
import { requireApiUser } from "@/lib/auth/session";
import { AppError, errorResponse } from "@/lib/errors";
import { rateLimit } from "@/lib/rate-limit";
import { initializeContributionPayment } from "@/lib/payments/chapa/service";
import { chapaInitializeSchema } from "@/lib/validation/schemas";

export async function POST(req: Request) {
  try {
    const user = await requireApiUser();
    rateLimit(`chapa-init:${user.id}`, 5, 60_000);
    const parsed = chapaInitializeSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new AppError("VALIDATION", "Invalid request.");
    const { checkoutUrl, txRef } = await initializeContributionPayment(user, parsed.data.contributionId);
    return Response.json({ checkoutUrl, txRef });
  } catch (err) {
    return errorResponse(err);
  }
}
