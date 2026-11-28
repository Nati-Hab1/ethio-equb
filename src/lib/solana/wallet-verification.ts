/**
 * Wallet ownership proof (Sign-In-With-Solana style).
 *
 * 1. createWalletChallenge: server generates a random single-use nonce bound to
 *    (user, address) with a 10-minute expiry, and the exact message to sign.
 * 2. The wallet signs the message bytes (`signMessage`, no transaction, no fee).
 * 3. verifyWalletChallenge: server checks the ed25519 signature against the
 *    claimed public key, that the nonce belongs to this user+address, is unused
 *    and unexpired, then marks it used (replay protection) and stores the wallet.
 *
 * A wallet address typed or sent by the client is never trusted on its own.
 */
import "server-only";
import { randomBytes } from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import bs58 from "bs58";
import nacl from "tweetnacl";
import { PublicKey } from "@solana/web3.js";
import { getDb } from "@/lib/db/client";
import { walletChallenges, wallets, type User } from "@/lib/db/schema";
import { AppError } from "@/lib/errors";
import { audit } from "@/lib/notifications/service";

const CHALLENGE_TTL_MS = 10 * 60 * 1000;

export function buildChallengeMessage(params: { address: string; nonce: string; issuedAt: Date; expiresAt: Date; domain: string }) {
  return [
    `${params.domain} wants you to verify ownership of this Solana wallet for your Equb account.`,
    "",
    `Wallet: ${params.address}`,
    `Nonce: ${params.nonce}`,
    `Issued At: ${params.issuedAt.toISOString()}`,
    `Expires At: ${params.expiresAt.toISOString()}`,
    "",
    "Signing this message does not send a transaction or cost any fees.",
  ].join("\n");
}

/** Pure signature check. Exported for unit tests. */
export function verifyEd25519(message: string, signatureBase58: string, address: string): boolean {
  try {
    const sig = bs58.decode(signatureBase58);
    const pk = new PublicKey(address).toBytes();
    return nacl.sign.detached.verify(new TextEncoder().encode(message), sig, pk);
  } catch {
    return false;
  }
}

export async function createWalletChallenge(user: User, address: string, domain: string) {
  try {
    new PublicKey(address);
  } catch {
    throw new AppError("VALIDATION", "Not a valid Solana address.");
  }
  const nonce = randomBytes(16).toString("hex");
  const issuedAt = new Date();
  const expiresAt = new Date(issuedAt.getTime() + CHALLENGE_TTL_MS);
  const message = buildChallengeMessage({ address, nonce, issuedAt, expiresAt, domain });
  await getDb().insert(walletChallenges).values({ userId: user.id, address, nonce, message, expiresAt });
  return { nonce, message, expiresAt };
}

export async function verifyWalletChallenge(user: User, address: string, nonce: string, signature: string) {
  const db = getDb();
  return db.transaction(async (tx) => {
    // Atomically consume the nonce: only an unused, unexpired nonce for THIS user+address matches.
    const [challenge] = await tx
      .update(walletChallenges)
      .set({ usedAt: new Date() })
      .where(
        and(
          eq(walletChallenges.nonce, nonce),
          eq(walletChallenges.userId, user.id),
          eq(walletChallenges.address, address),
          isNull(walletChallenges.usedAt),
          gt(walletChallenges.expiresAt, new Date()),
        ),
      )
      .returning();
    if (!challenge) throw new AppError("VALIDATION", "This verification request expired or was already used. Try again.");
    if (!verifyEd25519(challenge.message, signature, address)) {
      throw new AppError("VALIDATION", "Signature does not match this wallet.");
    }

    const owner = await tx.query.wallets.findFirst({ where: eq(wallets.address, address) });
    if (owner && owner.userId !== user.id) {
      throw new AppError("CONFLICT", "This wallet is already linked to another Equb account.");
    }
    const now = new Date();
    const [wallet] = await tx
      .insert(wallets)
      .values({ userId: user.id, address, verified: true, verifiedAt: now })
      .onConflictDoUpdate({ target: wallets.address, set: { verified: true, verifiedAt: now } })
      .returning();
    await audit(tx, { actorUserId: user.id, equbId: null, action: "wallet.verified", metadata: { address } });
    return wallet;
  });
}
