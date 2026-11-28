import { randomBytes, randomInt } from "node:crypto";

/** Unambiguous alphabet (no 0/O, 1/I/L) for codes read aloud or typed on phones. */
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

/**
 * 8-char invite code from a CSPRNG: 31^8 ≈ 8.5e11 combinations, so codes
 * cannot practically be enumerated (join endpoints are also rate limited).
 */
export function generateInviteCode(): string {
  let code = "";
  for (let i = 0; i < 8; i++) code += ALPHABET[randomInt(ALPHABET.length)];
  return code;
}

/** Random positive i64 used as the on-chain Equb seed (fits Postgres bigint). */
export function generateEqubSeed(): bigint {
  const buf = randomBytes(8);
  buf[7] &= 0x7f; // clear sign bit (little-endian high byte)
  return buf.readBigUInt64LE(0);
}
