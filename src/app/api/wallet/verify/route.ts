/** POST /api/wallet/verify { address, nonce, signature } -> verified wallet. */
import { requireApiUser } from "@/lib/auth/session";
import { AppError, errorResponse } from "@/lib/errors";
import { rateLimit } from "@/lib/rate-limit";
import { verifyWalletChallenge } from "@/lib/solana/wallet-verification";
import { walletVerifySchema } from "@/lib/validation/schemas";

export async function POST(req: Request) {
  try {
    const user = await requireApiUser();
    rateLimit(`wallet-verify:${user.id}`, 10, 60_000);
    const parsed = walletVerifySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new AppError("VALIDATION", "Invalid verification request.");
    const w = await verifyWalletChallenge(user, parsed.data.address, parsed.data.nonce, parsed.data.signature);
    return Response.json({ address: w.address, verifiedAt: w.verifiedAt });
  } catch (err) {
    return errorResponse(err);
  }
}
