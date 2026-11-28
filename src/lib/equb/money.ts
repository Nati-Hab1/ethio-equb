/**
 * Exact money handling. All amounts are bigint MINOR units.
 *
 * INVARIANT: no function in this file converts money through `Number` /
 * floating point. Decimal strings are parsed digit-by-digit.
 */

export type Currency = "ETB" | "EQUSD";

/** Decimal places per currency. ETB = santim (2). EQUSD = demo SPL token, 6 decimals like USDC. */
export const CURRENCY_DECIMALS: Record<Currency, number> = { ETB: 2, EQUSD: 6 };

export const CURRENCY_LABEL: Record<Currency, string> = {
  ETB: "ETB",
  EQUSD: "EQUSD (devnet demo token)",
};

/** Parse a user/provider decimal string ("1,000.50", "100", 100) into minor units. Throws on bad input. */
export function parseAmount(input: string | number, currency: Currency): bigint {
  const decimals = CURRENCY_DECIMALS[currency];
  // Numbers from JSON (e.g. Chapa `amount: 100`) are converted via their
  // shortest round-trip string, which is exact for the 2-decimal values involved.
  const raw = (typeof input === "number" ? String(input) : input).trim().replaceAll(",", "");
  const match = /^(\d+)(?:\.(\d+))?$/.exec(raw);
  if (!match) throw new Error(`Invalid amount: "${input}"`);
  const [, whole, frac = ""] = match;
  if (frac.length > decimals) {
    // Allow trailing zeros beyond precision ("100.000" for ETB) but nothing else.
    if (/[^0]/.test(frac.slice(decimals))) {
      throw new Error(`Amount "${input}" has more than ${decimals} decimal places`);
    }
  }
  const fracPadded = (frac + "0".repeat(decimals)).slice(0, decimals);
  return BigInt(whole) * 10n ** BigInt(decimals) + BigInt(fracPadded || "0");
}

/** Minor units -> plain decimal string ("1000.50"). Used for provider APIs. */
export function toDecimalString(minor: bigint, currency: Currency): string {
  const decimals = CURRENCY_DECIMALS[currency];
  const negative = minor < 0n;
  const abs = negative ? -minor : minor;
  const base = 10n ** BigInt(decimals);
  const whole = abs / base;
  const frac = (abs % base).toString().padStart(decimals, "0");
  return `${negative ? "-" : ""}${whole}.${frac}`;
}

/** Human display: "1,000.50 ETB" / "25.00 EQUSD". Trims token decimals to 2 when exact. */
export function formatMoney(minor: bigint, currency: Currency): string {
  const [whole, frac] = toDecimalString(minor, currency).split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const trimmed = frac.replace(/0+$/, "").padEnd(2, "0");
  return `${grouped}.${trimmed} ${currency}`;
}

/** Pot paid to one recipient per round. */
export function potPerRound(contributionAmount: bigint, memberCount: number): bigint {
  if (!Number.isInteger(memberCount) || memberCount < 2) throw new Error("memberCount must be >= 2");
  return contributionAmount * BigInt(memberCount);
}

/** Serialise bigint for JSON / client components. */
export const bigintToString = (v: bigint) => v.toString();
