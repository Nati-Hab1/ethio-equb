import { describe, expect, it } from "vitest";
import bs58 from "bs58";
import nacl from "tweetnacl";
import { Keypair } from "@solana/web3.js";
import { buildChallengeMessage, verifyEd25519 } from "@/lib/solana/wallet-verification";
import { rateLimit } from "@/lib/rate-limit";
import { createEqubSchema, inviteCodeSchema } from "@/lib/validation/schemas";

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
      contributionAmount: "25",
      frequency: "weekly",
      maxMembers: 4,
      startDate: "2026-12-01",
    };
    expect(createEqubSchema.safeParse(base).success).toBe(true);
    expect(createEqubSchema.safeParse({ ...base, contributionAmount: "0" }).success).toBe(false);
    expect(createEqubSchema.safeParse({ ...base, contributionAmount: "12.3456789" }).success).toBe(false);
    expect(createEqubSchema.safeParse({ ...base, contributionAmount: "1000001" }).success).toBe(false);
    expect(createEqubSchema.safeParse({ ...base, maxMembers: 1 }).success).toBe(false);
    expect(createEqubSchema.safeParse({ ...base, maxMembers: 21 }).success).toBe(false);
    expect(createEqubSchema.safeParse({ ...base, frequency: "daily" }).success).toBe(false);
    const parsed = createEqubSchema.parse({ ...base, contributionAmount: "25.5" });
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
