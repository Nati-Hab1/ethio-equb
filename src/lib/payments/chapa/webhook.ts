/**
 * Chapa webhook authentication.
 *
 * Per https://developer.chapa.co/integrations/webhooks Chapa sends two headers:
 *   - `x-chapa-signature`: HMAC-SHA256(secret, payload)          (hex)
 *   - `chapa-signature`:   HMAC-SHA256(secret, secret)          (hex)
 * where `secret` is the webhook secret hash configured in the Chapa dashboard.
 * The docs say a request is authentic if either header is present and valid.
 *
 * We prefer the payload signature over the RAW request body (re-serialising
 * parsed JSON can change bytes). Chapa's own sample signs JSON.stringify(body),
 * so we also accept that canonical form. Comparisons are constant-time.
 *
 * A valid signature is NOT treated as proof of payment: the handler still
 * re-queries Chapa's verify endpoint before settling anything.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

function hmacHex(secret: string, data: string): string {
  return createHmac("sha256", secret).update(data, "utf8").digest("hex");
}

function safeEqualHex(a: string, b: string): boolean {
  const ab = Buffer.from(a.trim().toLowerCase(), "utf8");
  const bb = Buffer.from(b.trim().toLowerCase(), "utf8");
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

export type WebhookHeaders = { xChapaSignature: string | null; chapaSignature: string | null };

export function verifyChapaWebhook(rawBody: string, headers: WebhookHeaders, secret: string): boolean {
  if (!secret) return false;
  if (headers.xChapaSignature) {
    const candidates = [hmacHex(secret, rawBody)];
    try {
      candidates.push(hmacHex(secret, JSON.stringify(JSON.parse(rawBody))));
    } catch {
      /* non-JSON body: only the raw form applies */
    }
    if (candidates.some((c) => safeEqualHex(c, headers.xChapaSignature!))) return true;
  }
  if (headers.chapaSignature && safeEqualHex(hmacHex(secret, secret), headers.chapaSignature)) {
    return true;
  }
  return false;
}
