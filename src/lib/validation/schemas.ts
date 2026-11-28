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
    paymentModel: z.enum(["chapa_etb", "solana_spl"]),
    /** Decimal string in major units, e.g. "1000" ETB or "25.5" EQUSD. */
    contributionAmount: z.string().trim().min(1, "Enter a contribution amount"),
    frequency: z.enum(["weekly", "biweekly", "monthly"]),
    maxMembers: z.coerce.number().int().min(2, "At least 2 members").max(20, "At most 20 members"),
    graceDays: z.coerce.number().int().min(0).max(14).default(0),
    startDate: z.coerce.date(),
  })
  .transform((v, ctx) => {
    const currency = v.paymentModel === "chapa_etb" ? ("ETB" as const) : ("EQUSD" as const);
    let amountMinor: bigint;
    try {
      amountMinor = parseAmount(v.contributionAmount, currency);
    } catch {
      ctx.addIssue({ code: "custom", path: ["contributionAmount"], message: "Enter a valid amount" });
      return z.NEVER;
    }
    if (amountMinor <= 0n) {
      ctx.addIssue({ code: "custom", path: ["contributionAmount"], message: "Amount must be greater than zero" });
      return z.NEVER;
    }
    // Chapa test/live checkout minimum is small but non-zero; keep a sane floor/ceiling for ETB.
    if (currency === "ETB" && (amountMinor < 1_000n || amountMinor > 10_000_000_00n)) {
      ctx.addIssue({ code: "custom", path: ["contributionAmount"], message: "ETB amount must be between 10 and 10,000,000" });
      return z.NEVER;
    }
    return { ...v, currency, contributionAmountMinor: amountMinor };
  });
export type CreateEqubInput = z.input<typeof createEqubSchema>;

export const inviteCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{8}$/, "Invite codes are 8 letters/numbers");

export const uuidSchema = z.uuid();

export const payoutOrderSchema = z.object({
  equbId: z.uuid(),
  memberIds: z.array(z.uuid()).min(2).max(20),
});

export const manualPayoutSchema = z.object({
  equbId: z.uuid(),
  roundNumber: z.coerce.number().int().min(1),
  reference: z.string().trim().min(3, "Enter the transfer reference").max(120),
});

export const walletChallengeSchema = z.object({ address: base58Address });
export const walletVerifySchema = z.object({
  address: base58Address,
  nonce: z.string().min(16).max(64),
  /** base58 ed25519 signature over the exact challenge message. */
  signature: z.string().min(64).max(100),
});

export const chapaInitializeSchema = z.object({ contributionId: z.uuid() });
export const txRefSchema = z.string().regex(/^eq-[a-z0-9-]{10,60}$/);

export const solanaSyncSchema = z.object({
  equbId: z.uuid(),
  /** Optional hint: a signature the client just sent. Verified, never trusted. */
  signature: z
    .string()
    .regex(/^[1-9A-HJ-NP-Za-km-z]{64,90}$/)
    .optional(),
});

export const solanaLinkSchema = z.object({ equbId: z.uuid() });
