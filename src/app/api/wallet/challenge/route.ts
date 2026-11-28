/** POST /api/wallet/challenge { address } -> { nonce, message, expiresAt }. Single-use, 10 min. */
import { requireApiUser } from "@/lib/auth/session";
import { AppError, errorResponse } from "@/lib/errors";
import { rateLimit } from "@/lib/rate-limit";
import { createWalletChallenge } from "@/lib/solana/wallet-verification";
import { walletChallengeSchema } from "@/lib/validation/schemas";

export async function POST(req: Request) {
  try {
    const user = await requireApiUser();
    rateLimit(`wallet-challenge:${user.id}`, 10, 60_000);
    const parsed = walletChallengeSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new AppError("VALIDATION", "Not a valid Solana address.");
    const domain = new URL(req.url).host;
    return Response.json(await createWalletChallenge(user, parsed.data.address, domain));
  } catch (err) {
    return errorResponse(err);
  }
}
