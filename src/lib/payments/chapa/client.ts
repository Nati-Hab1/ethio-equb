/**
 * Minimal Chapa REST client (server-only). Docs: https://developer.chapa.co
 *
 *   POST {base}/transaction/initialize   -> { status, message, data: { checkout_url } }
 *   GET  {base}/transaction/verify/:ref  -> { status, message, data: { status, amount, currency, tx_ref, reference, ... } }
 *
 * The secret key (CHAPA_SECRET_KEY) never leaves the server.
 */
import "server-only";
import { z } from "zod";
import { AppError } from "@/lib/errors";

const BASE_URL = process.env.CHAPA_BASE_URL ?? "https://api.chapa.co/v1";

export function chapaConfigured(): boolean {
  return !!process.env.CHAPA_SECRET_KEY;
}

function secretKey(): string {
  const key = process.env.CHAPA_SECRET_KEY;
  if (!key) throw new AppError("NOT_CONFIGURED", "ETB payments are not configured on this server (CHAPA_SECRET_KEY).");
  return key;
}

/** True when using Chapa test keys. Shown in the UI so test payments are never mistaken for real money. */
export function chapaTestMode(): boolean {
  return (process.env.CHAPA_SECRET_KEY ?? "").includes("TEST");
}

export type ChapaInitializeRequest = {
  amount: string; // decimal string, e.g. "500.00"
  currency: "ETB";
  email?: string;
  first_name?: string;
  last_name?: string;
  tx_ref: string;
  callback_url: string;
  return_url: string;
  customization?: { title?: string; description?: string };
  meta?: Record<string, unknown>;
};

const initializeResponse = z.object({
  status: z.string(),
  message: z.unknown().optional(),
  data: z.object({ checkout_url: z.url() }).nullable().optional(),
});

const verifyResponse = z.object({
  status: z.string(),
  message: z.unknown().optional(),
  data: z
    .object({
      status: z.string(),
      amount: z.union([z.number(), z.string()]),
      currency: z.string(),
      tx_ref: z.string(),
      reference: z.string().nullable().optional(),
      method: z.string().nullable().optional(),
      payment_method: z.string().nullable().optional(),
      mode: z.string().nullable().optional(),
    })
    .passthrough()
    .nullable()
    .optional(),
});
export type ChapaVerifyData = NonNullable<z.infer<typeof verifyResponse>["data"]>;

type FetchLike = typeof fetch;

export async function chapaInitialize(body: ChapaInitializeRequest, fetchImpl: FetchLike = fetch): Promise<string> {
  const res = await fetchImpl(`${BASE_URL}/transaction/initialize`, {
    method: "POST",
    headers: { Authorization: `Bearer ${secretKey()}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const json = await res.json().catch(() => null);
  const parsed = initializeResponse.safeParse(json);
  if (!res.ok || !parsed.success || parsed.data.status !== "success" || !parsed.data.data?.checkout_url) {
    // Log provider detail server-side only; show a generic message to the user.
    console.error("[chapa] initialize failed", res.status, JSON.stringify(json)?.slice(0, 500));
    throw new AppError("PROVIDER_ERROR", "Could not start the Chapa checkout. Please try again.");
  }
  return parsed.data.data.checkout_url;
}

/**
 * Returns Chapa's view of a transaction, or null when Chapa has no record /
 * payment not completed yet (404 "Payment not paid yet").
 */
export async function chapaVerify(txRef: string, fetchImpl: FetchLike = fetch): Promise<ChapaVerifyData | null> {
  const res = await fetchImpl(`${BASE_URL}/transaction/verify/${encodeURIComponent(txRef)}`, {
    headers: { Authorization: `Bearer ${secretKey()}` },
    cache: "no-store",
  });
  const json = await res.json().catch(() => null);
  if (res.status === 404) return null;
  const parsed = verifyResponse.safeParse(json);
  if (!res.ok || !parsed.success) {
    console.error("[chapa] verify failed", res.status, JSON.stringify(json)?.slice(0, 500));
    throw new AppError("PROVIDER_ERROR", "Could not verify the payment with Chapa. Please try again shortly.");
  }
  return parsed.data.data ?? null;
}
