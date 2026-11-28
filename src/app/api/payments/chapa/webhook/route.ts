/**
 * POST /api/payments/chapa/webhook — Chapa server-to-server events.
 *  1. Read the RAW body and authenticate the signature (CHAPA_WEBHOOK_SECRET).
 *  2. Extract tx_ref; ignore events that are not ours.
 *  3. Re-verify with Chapa's API and settle idempotently.
 * Returns 200 for handled/ignored events so Chapa stops retrying; 401 for bad
 * signatures; 5xx only on transient failures (Chapa retries up to 10 times / 72h).
 */
import { verifyChapaWebhook } from "@/lib/payments/chapa/webhook";
import { verifyAndSettlePayment } from "@/lib/payments/chapa/service";
import { txRefSchema } from "@/lib/validation/schemas";

export async function POST(req: Request) {
  const raw = await req.text();
  const secret = process.env.CHAPA_WEBHOOK_SECRET ?? "";
  const authentic = verifyChapaWebhook(
    raw,
    { xChapaSignature: req.headers.get("x-chapa-signature"), chapaSignature: req.headers.get("chapa-signature") },
    secret,
  );
  if (!authentic) return Response.json({ ok: false }, { status: 401 });

  let txRef: unknown;
  try {
    txRef = (JSON.parse(raw) as { tx_ref?: unknown }).tx_ref;
  } catch {
    return Response.json({ ok: false }, { status: 400 });
  }
  const ref = txRefSchema.safeParse(txRef);
  if (!ref.success) return Response.json({ ok: true, ignored: true });

  try {
    const result = await verifyAndSettlePayment(ref.data);
    return Response.json({ ok: true, status: result.status });
  } catch (e) {
    console.error("[chapa] webhook processing failed", e);
    return Response.json({ ok: false }, { status: 503 });
  }
}
