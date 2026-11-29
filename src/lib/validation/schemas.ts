/**
 * Zod schemas for every client -> server input. Route handlers and server
 * actions parse with these before touching the database.
 */
import { z } from "zod";
import { parseAmount } from "@/lib/equb/money";

const base58Address = z
  .string()
  .trim()
  .regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/, "Not a valid Solana address");

export const createEqubSchema = z
  .object({
    name: z.string().trim().min(3, "Name must be at least 3 characters").max(80),
    description: z.string().trim().max(500).default(""),
    rules: z.string().trim().max(2000).default(""),
    /** Decimal string in major units, e.g. "25.5" EQUSD. */
    contributionAmount: z.string().trim().min(1, "Enter a contribution amount"),
    frequency: z.enum(["weekly", "biweekly", "monthly"]),
    maxMembers: z.coerce.number().int().min(2, "At least 2 members").max(20, "At most 20 members"),
    graceDays: z.coerce.number().int().min(0).max(14).default(0),
    startDate: z.coerce.date(),
  })
  .transform((v, ctx) => {
    let amountMinor: bigint;
    try {
      amountMinor = parseAmount(v.contributionAmount, "EQUSD");
    } catch {
      ctx.addIssue({ code: "custom", path: ["contributionAmount"], message: "Enter a valid amount" });
      return z.NEVER;
    }
    if (amountMinor <= 0n) {
      ctx.addIssue({ code: "custom", path: ["contributionAmount"], message: "Amount must be greater than zero" });
      return z.NEVER;
    }
    // The pot (amount x members) must fit in the program's u64; 1,000,000 EQUSD per member is far below that.
    if (amountMinor > 1_000_000_000_000n) {
      ctx.addIssue({ code: "custom", path: ["contributionAmount"], message: "Amount must be at most 1,000,000 EQUSD" });
      return z.NEVER;
    }
    return { ...v, currency: "EQUSD" as const, contributionAmountMinor: amountMinor };
  });
export type CreateEqubInput = z.input<typeof createEqubSchema>;

export const inviteCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{8}$/, "Invite codes are 8 letters/numbers");

export const uuidSchema = z.uuid();

export const walletChallengeSchema = z.object({ address: base58Address });
export const walletVerifySchema = z.object({
  address: base58Address,
  nonce: z.string().min(16).max(64),
  /** base58 ed25519 signature over the exact challenge message. */
  signature: z.string().min(64).max(100),
});

export const solanaSyncSchema = z.object({
  equbId: z.uuid(),
  /** Optional hint: a signature the client just sent. Verified, never trusted. */
  signature: z
    .string()
    .regex(/^[1-9A-HJ-NP-Za-km-z]{64,90}$/)
    .optional(),
});

