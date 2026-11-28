import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import bs58 from "bs58";
import nacl from "tweetnacl";
import { Keypair } from "@solana/web3.js";
import { verifyChapaWebhook } from "@/lib/payments/chapa/webhook";
import { buildChallengeMessage, verifyEd25519 } from "@/lib/solana/wallet-verification";
import { evaluateChapaVerification } from "@/lib/payments/chapa/service";
import { rateLimit } from "@/lib/rate-limit";
import { createEqubSchema, inviteCodeSchema } from "@/lib/validation/schemas";

const SECRET = "test-webhook-secret";
const hmac = (data: string) => createHmac("sha256", SECRET).update(data).digest("hex");

describe("Chapa webhook signature", () => {
  const body = JSON.stringify({ event: "charge.success", tx_ref: "eq-abc", status: "success" });

  it("accepts a valid x-chapa-signature over the raw body", () => {
    expect(verifyChapaWebhook(body, { xChapaSignature: hmac(body), chapaSignature: null }, SECRET)).toBe(true);
  });
  it("accepts a valid chapa-signature (HMAC of secret)", () => {
    expect(verifyChapaWebhook(body, { xChapaSignature: null, chapaSignature: hmac(SECRET) }, SECRET)).toBe(true);
  });
  it("rejects tampered payloads", () => {
    const tampered = body.replace("eq-abc", "eq-xyz");
    expect(verifyChapaWebhook(tampered, { xChapaSignature: hmac(body), chapaSignature: null }, SECRET)).toBe(false);
  });
  it("rejects missing headers, wrong secret, and empty secret", () => {
    expect(verifyChapaWebhook(body, { xChapaSignature: null, chapaSignature: null }, SECRET)).toBe(false);
    expect(verifyChapaWebhook(body, { xChapaSignature: hmac(body), chapaSignature: null }, "other")).toBe(false);
    expect(verifyChapaWebhook(body, { xChapaSignature: hmac(body), chapaSignature: null }, "")).toBe(false);
  });
});

describe("Chapa verify evaluation (never trust redirects)", () => {
  const expected = { txRef: "eq-1", amount: 100_000n };
  const ok = { status: "success", amount: 1000, currency: "ETB", tx_ref: "eq-1" };
  it("success only when status, currency, amount and reference all match", () => {
    expect(evaluateChapaVerification(ok, expected).outcome).toBe("success");
    expect(evaluateChapaVerification({ ...ok, amount: "1000.00" }, expected).outcome).toBe("success");
    expect(evaluateChapaVerification({ ...ok, amount: 999 }, expected).outcome).toBe("failed");
    expect(evaluateChapaVerification({ ...ok, currency: "USD" }, expected).outcome).toBe("failed");
    expect(evaluateChapaVerification({ ...ok, tx_ref: "eq-2" }, expected).outcome).toBe("failed");
    expect(evaluateChapaVerification({ ...ok, status: "failed" }, expected).outcome).toBe("failed");
    expect(evaluateChapaVerification({ ...ok, status: "pending" }, expected).outcome).toBe("pending");
    expect(evaluateChapaVerification(null, expected).outcome).toBe("pending");
  });
});

describe("wallet ownership signature", () => {
  const kp = Keypair.generate();
  const address = kp.publicKey.toBase58();
  const message = buildChallengeMessage({
    address,
    nonce: "a".repeat(32),
    issuedAt: new Date(),
    expiresAt: new Date(Date.now() + 60_000),
    domain: "localhost",
  });
  const sign = (m: string, secret = kp.secretKey) => bs58.encode(nacl.sign.detached(new TextEncoder().encode(m), secret));

  it("accepts the wallet's signature over the exact challenge", () => {
    expect(verifyEd25519(message, sign(message), address)).toBe(true);
  });
  it("rejects a signature from another wallet", () => {
    expect(verifyEd25519(message, sign(message, Keypair.generate().secretKey), address)).toBe(false);
  });
  it("rejects a signature over a different message (nonce swap)", () => {
    expect(verifyEd25519(message, sign(message.replace("aaaa", "bbbb")), address)).toBe(false);
  });
  it("rejects garbage", () => {
    expect(verifyEd25519(message, "not-base58!", address)).toBe(false);
  });
});

describe("input validation", () => {
  it("rejects invalid Equb configurations", () => {
    const base = {
      name: "Test Equb",
      paymentModel: "chapa_etb",
      contributionAmount: "500",
      frequency: "weekly",
      maxMembers: 4,
      startDate: "2026-12-01",
    };
    expect(createEqubSchema.safeParse(base).success).toBe(true);
    expect(createEqubSchema.safeParse({ ...base, contributionAmount: "0" }).success).toBe(false);
    expect(createEqubSchema.safeParse({ ...base, contributionAmount: "12.345" }).success).toBe(false);
    expect(createEqubSchema.safeParse({ ...base, maxMembers: 1 }).success).toBe(false);
    expect(createEqubSchema.safeParse({ ...base, maxMembers: 21 }).success).toBe(false);
    expect(createEqubSchema.safeParse({ ...base, frequency: "daily" }).success).toBe(false);
    const parsed = createEqubSchema.parse({ ...base, paymentModel: "solana_spl", contributionAmount: "25.5" });
    expect(parsed.currency).toBe("EQUSD");
    expect(parsed.contributionAmountMinor).toBe(25_500_000n);
  });
  it("normalises invite codes and rejects malformed ones", () => {
    expect(inviteCodeSchema.parse(" ab3k9pqz ")).toBe("AB3K9PQZ");
    expect(inviteCodeSchema.safeParse("short").success).toBe(false);
    expect(inviteCodeSchema.safeParse("'; drop--").success).toBe(false);
  });
});

describe("rate limiter", () => {
  it("blocks after the limit within a window and resets after", () => {
    const key = `t-${Math.random()}`;
    for (let i = 0; i < 3; i++) rateLimit(key, 3, 1000, 0);
    expect(() => rateLimit(key, 3, 1000, 10)).toThrow(/Too many/);
    expect(() => rateLimit(key, 3, 1000, 2000)).not.toThrow();
  });
});
