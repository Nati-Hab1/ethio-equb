/**
 * POST /api/solana/sync { equbId, signature? }
 * Re-reads the Equb's on-chain account and its program transactions, then
 * mirrors confirmed state into Postgres. A client-supplied signature is only a
 * hint and is rejected unless it is a successful transaction of THIS program
 * touching THIS Equb account.
 */
import { requireApiUser } from "@/lib/auth/session";
import { AppError, errorResponse } from "@/lib/errors";
import { rateLimit } from "@/lib/rate-limit";
import { syncEqubFromChain } from "@/lib/solana/sync";
import { solanaSyncSchema } from "@/lib/validation/schemas";

export const maxDuration = 60;

export async function POST(req: Request) {
  try {
    const user = await requireApiUser();
    rateLimit(`solana-sync:${user.id}`, 30, 60_000);
    const parsed = solanaSyncSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new AppError("VALIDATION", "Invalid request.");
    const result = await syncEqubFromChain(user, parsed.data.equbId, parsed.data.signature);
    return Response.json(result);
  } catch (err) {
    return errorResponse(err);
  }
}
