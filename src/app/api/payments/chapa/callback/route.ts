/**
 * GET /api/payments/chapa/callback?trx_ref=...&status=...
 * Chapa calls this after checkout. Query params are treated only as a HINT of
 * which tx_ref to re-verify; settlement happens only after Chapa's verify API
 * confirms status, amount and currency.
 */
import { errorResponse } from "@/lib/errors";
import { verifyAndSettlePayment } from "@/lib/payments/chapa/service";
import { txRefSchema } from "@/lib/validation/schemas";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const ref = txRefSchema.safeParse(url.searchParams.get("trx_ref") ?? url.searchParams.get("tx_ref"));
    if (!ref.success) return Response.json({ ok: false }, { status: 400 });
    const result = await verifyAndSettlePayment(ref.data);
    return Response.json({ ok: true, status: result.status });
  } catch (err) {
    return errorResponse(err);
  }
}
