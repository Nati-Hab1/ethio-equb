/**
 * Chain -> database mirror for Solana Equbs (server-only).
 *
 * Source of truth: the on-chain `Equb` account and the program's emitted
 * events. Postgres is a query cache that is only ever written FROM verified
 * chain data. Nothing the browser sends is trusted:
 *
 *  1. A client-supplied signature is only a hint. `verifyHintSignature` fetches
 *     it from RPC and rejects it unless it (a) succeeded, (b) invoked THIS
 *     program, and (c) touched THIS Equb's PDA.
 *  2. The Equb PDA is re-derived from (organizer's VERIFIED wallet, seed) and the
 *     on-chain config (organizer, mint, amount, member count) must equal the DB
 *     row, otherwise we refuse to link it.
 *  3. Contributions/payouts are recorded from program events parsed with
 *     Anchor's EventParser, which attributes "Program data:" logs to the program
 *     that actually emitted them (another program cannot forge our events).
 *     Each contribution is cross-checked against the vault's token balance
 *     delta in the same transaction.
 *  4. After processing, DB state is compared with the account bitmask/round; any
 *     drift is reported in the response.
 *
 * Idempotent: signatures are unique in `payments.solana_signature` /
 * `payouts.solana_signature`, and every write checks for an existing row.
 */
import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { BorshCoder, EventParser } from "@anchor-lang/core";
import { Connection, PublicKey, type VersionedTransactionResponse } from "@solana/web3.js";
import { getDb } from "@/lib/db/client";
import { contributions, equbMembers, equbs, payments, payouts, rounds, users, wallets, type Equb, type User } from "@/lib/db/schema";
import { AppError } from "@/lib/errors";
import { activateEqubRounds, recordPayoutAndAdvance, settleContribution, type Tx } from "@/lib/equb/service";
import { audit, notify } from "@/lib/notifications/service";
import idlJson from "./idl/equb.json";
import { publicSolanaConfig } from "./config";
import { deriveEqubPda, deriveVaultPda, getProgram, programId } from "./program";

export function serverConnection(): Connection {
  return new Connection(process.env.SOLANA_RPC_URL || publicSolanaConfig.rpcUrl, "confirmed");
}

type ParsedEvent = { name: string; data: Record<string, unknown> };
type ChainTx = { signature: string; blockTime: Date; events: ParsedEvent[]; vaultDelta: bigint | null };

const norm = (s: string) => s.replace(/_/g, "").toLowerCase();
const pk = (v: unknown) => (v as PublicKey).toBase58();

function parseEvents(logs: string[]): ParsedEvent[] {
  const parser = new EventParser(programId(), new BorshCoder(idlJson as never));
  return [...parser.parseLogs(logs)].map((e) => ({ name: norm(e.name), data: e.data as Record<string, unknown> }));
}

/** Net change of the vault token balance inside a transaction (for amount cross-checks). */
function vaultDelta(tx: VersionedTransactionResponse, vault: string): bigint | null {
  const keys = tx.transaction.message.getAccountKeys({ accountKeysFromLookups: tx.meta?.loadedAddresses });
  const all = [...keys.staticAccountKeys, ...(keys.accountKeysFromLookups?.writable ?? []), ...(keys.accountKeysFromLookups?.readonly ?? [])].map((k) => k.toBase58());
  const idx = all.indexOf(vault);
  if (idx < 0) return null;
  const pre = tx.meta?.preTokenBalances?.find((b) => b.accountIndex === idx)?.uiTokenAmount.amount ?? "0";
  const post = tx.meta?.postTokenBalances?.find((b) => b.accountIndex === idx)?.uiTokenAmount.amount ?? "0";
  return BigInt(post) - BigInt(pre);
}

/**
 * Confirmed transactions are immutable, so parsed results are cached per server
 * instance. This keeps re-syncs cheap and avoids public-RPC rate limits (429).
 */
const txCache = new Map<string, ChainTx | null>();

async function withRpcRetry<T>(fn: () => Promise<T>, attempts = 5): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await fn();
    } catch (e) {
      if (i >= attempts - 1 || !/429|Too Many Requests/i.test(String((e as Error).message))) throw e;
      await new Promise((r) => setTimeout(r, 800 * 2 ** i));
    }
  }
}

async function loadTx(conn: Connection, signature: string, vault: string): Promise<ChainTx | null> {
  if (txCache.has(signature)) return txCache.get(signature)!;
  const tx = await withRpcRetry(() => conn.getTransaction(signature, { commitment: "confirmed", maxSupportedTransactionVersion: 0 }));
  if (!tx) return null; // not yet visible: do not cache
  if (tx.meta?.err) {
    txCache.set(signature, null);
    return null;
  }
  const parsed: ChainTx = {
    signature,
    blockTime: new Date((tx.blockTime ?? Math.floor(Date.now() / 1000)) * 1000),
    events: parseEvents(tx.meta?.logMessages ?? []),
    vaultDelta: vaultDelta(tx, vault),
  };
  txCache.set(signature, parsed);
  return parsed;
}

/** Reject hint signatures that are not successful txs of our program touching this Equb. */
async function verifyHintSignature(conn: Connection, signature: string, equbPda: PublicKey) {
  const tx = await withRpcRetry(() => conn.getTransaction(signature, { commitment: "confirmed", maxSupportedTransactionVersion: 0 }));
  if (!tx) throw new AppError("NOT_FOUND", "Transaction not found or not yet confirmed. Try again in a few seconds.");
  if (tx.meta?.err) throw new AppError("VALIDATION", "That transaction failed on-chain.");
  const keys = tx.transaction.message.getAccountKeys({ accountKeysFromLookups: tx.meta?.loadedAddresses });
  const all = [...keys.staticAccountKeys, ...(keys.accountKeysFromLookups?.writable ?? []), ...(keys.accountKeysFromLookups?.readonly ?? [])].map((k) => k.toBase58());
  const invokesProgram = tx.transaction.message.compiledInstructions.some((ix) => all[ix.programIdIndex] === programId().toBase58());
  if (!invokesProgram || !all.includes(equbPda.toBase58())) {
    throw new AppError("VALIDATION", "That transaction does not belong to this Equb.");
  }
}

async function verifiedWalletOwner(tx: Tx, address: string) {
  const w = await tx.query.wallets.findFirst({ where: and(eq(wallets.address, address), eq(wallets.verified, true)) });
  return w?.userId ?? null;
}

export type SyncResult = {
  status: Equb["status"];
  onChain: { status: string; currentRound: number; members: number; contributedMask: number } | null;
  processedSignatures: number;
  drift: string[];
};

export async function syncEqubFromChain(user: User, equbId: string, hintSignature?: string): Promise<SyncResult> {
  const db = getDb();
  const equb = await db.query.equbs.findFirst({ where: eq(equbs.id, equbId) });
  if (!equb || equb.paymentModel !== "solana_spl" || equb.solanaEqubSeed === null) {
    throw new AppError("NOT_FOUND", "Solana Equb not found.");
  }

  // The PDA is derived from the organizer's VERIFIED wallet, not from client input.
  const organizerWallet = await db.query.wallets.findFirst({
    where: and(eq(wallets.userId, equb.organizerId), eq(wallets.verified, true)),
  });
  if (!organizerWallet) throw new AppError("CONFLICT", "The organizer has no verified wallet.");
  const pda = deriveEqubPda(new PublicKey(organizerWallet.address), equb.solanaEqubSeed);
  if (equb.solanaAddress && equb.solanaAddress !== pda.toBase58()) {
    throw new AppError("CONFLICT", "Equb address mismatch.");
  }
  const vault = deriveVaultPda(pda);

  const conn = serverConnection();
  if (hintSignature) await verifyHintSignature(conn, hintSignature, pda);

  const program = getProgram(conn);
  const chain = await withRpcRetry(() => program.account.equb.fetchNullable(pda));
  if (!chain) return { status: equb.status, onChain: null, processedSignatures: 0, drift: [] };

  // On-chain rules must match what members agreed to in the app.
  const mismatch: string[] = [];
  if (chain.organizer.toBase58() !== organizerWallet.address) mismatch.push("organizer");
  if (chain.mint.toBase58() !== equb.solanaMint) mismatch.push("mint");
  if (BigInt(chain.contributionAmount.toString()) !== equb.contributionAmount) mismatch.push("contribution amount");
  if (chain.maxMembers !== equb.maxMembers) mismatch.push("member count");
  if (mismatch.length) throw new AppError("CONFLICT", `On-chain Equb does not match the agreed rules (${mismatch.join(", ")}).`);

  // Collect program transactions for this Equb, oldest first.
  const sigInfos = await withRpcRetry(() => conn.getSignaturesForAddress(pda, { limit: 500 }, "confirmed"));
  const ordered = sigInfos.filter((s) => !s.err).reverse();
  const txs: ChainTx[] = [];
  for (const s of ordered) {
    if (!txCache.has(s.signature)) await new Promise((r) => setTimeout(r, 120)); // gentle on public RPC
    const t = await loadTx(conn, s.signature, vault.toBase58());
    if (t && t.events.length) txs.push(t);
  }

  const chainStatus = Object.keys(chain.status)[0];
  const onChainMembers = chain.members.map((m: PublicKey) => m.toBase58());

  await db.transaction(async (tx) => {
    const [locked] = await tx.select().from(equbs).where(eq(equbs.id, equbId)).for("update");
    let current = locked;

    // 1) Link + open.
    if (current.status === "pending_chain") {
      [current] = await tx
        .update(equbs)
        .set({ status: "open", solanaAddress: pda.toBase58(), updatedAt: new Date() })
        .where(eq(equbs.id, equbId))
        .returning();
      await audit(tx, { actorUserId: user.id, equbId, action: "solana.equb_linked", metadata: { pda: pda.toBase58() } });
    }

    // 2) Members & payout order mirror on-chain `members` (only wallets verified in the app).
    if (current.status === "open") {
      const existing = await tx.select().from(equbMembers).where(eq(equbMembers.equbId, equbId));
      for (const m of existing) await tx.update(equbMembers).set({ payoutPosition: -1000 - m.payoutPosition }).where(eq(equbMembers.id, m.id));
      for (const [i, address] of onChainMembers.entries()) {
        const userId = await verifiedWalletOwner(tx, address);
        if (!userId) continue; // a wallet not linked to any app account; it stays visible on-chain only
        const row = existing.find((m) => m.userId === userId);
        if (row) {
          await tx.update(equbMembers).set({ payoutPosition: i + 1, walletAddress: address, status: "active" }).where(eq(equbMembers.id, row.id));
        } else {
          await tx.insert(equbMembers).values({ equbId, userId, walletAddress: address, payoutPosition: i + 1 });
          if (userId !== current.organizerId) {
            const u = await tx.query.users.findFirst({ where: eq(users.id, userId) });
            await notify(tx, [current.organizerId], {
              type: "member_joined",
              title: "New member joined on-chain",
              message: `${u?.fullName ?? "A member"} joined ${current.name} (${i + 1}/${current.maxMembers}).`,
              href: `/equbs/${equbId}`,
              dedupeKey: `joined:${equbId}:${userId}`,
            });
          }
        }
      }
      // Rows whose wallet is no longer in the on-chain list are not members.
      const stale = existing.filter((m) => !onChainMembers.includes(m.walletAddress ?? ""));
      for (const m of stale) await tx.delete(equbMembers).where(eq(equbMembers.id, m.id));
    }

    // 3) Replay events in chain order.
    for (const t of txs) {
      for (const ev of t.events) {
        if (ev.name === "equbstarted" && current.status === "open") {
          const members = await tx.select().from(equbMembers).where(eq(equbMembers.equbId, equbId)).orderBy(asc(equbMembers.payoutPosition));
          if (members.length !== current.maxMembers) throw new AppError("CONFLICT", "On-chain members are not all linked to verified app wallets.");
          await activateEqubRounds(tx, current, members, t.blockTime);
          [current] = await tx.select().from(equbs).where(eq(equbs.id, equbId));
        }

        if (ev.name === "contributionmade") {
          if (await tx.query.payments.findFirst({ where: eq(payments.solanaSignature, t.signature) })) continue;
          const amount = BigInt(String(ev.data.amount));
          // Cross-check the event against the real token movement into the vault.
          if (amount !== current.contributionAmount || (t.vaultDelta !== null && t.vaultDelta !== amount)) {
            console.error("[solana] contribution amount mismatch", t.signature);
            continue;
          }
          const roundNumber = Number(ev.data.round) + 1;
          const member = await tx.query.equbMembers.findFirst({
            where: and(eq(equbMembers.equbId, equbId), eq(equbMembers.walletAddress, pk(ev.data.member))),
          });
          const round = await tx.query.rounds.findFirst({ where: and(eq(rounds.equbId, equbId), eq(rounds.roundNumber, roundNumber)) });
          if (!member || !round) continue;
          const c = await tx.query.contributions.findFirst({ where: and(eq(contributions.roundId, round.id), eq(contributions.memberId, member.id)) });
          if (!c) continue;
          await tx.insert(payments).values({
            contributionId: c.id,
            userId: member.userId,
            provider: "solana",
            amount,
            currency: "EQUSD",
            txRef: t.signature,
            solanaSignature: t.signature,
            paymentMethod: "solana_wallet",
            status: "success",
            verifiedAt: new Date(),
            createdAt: t.blockTime,
          });
          await settleContribution(tx, c.id, t.blockTime);
          await notify(tx, [member.userId], {
            type: "payment_success",
            title: "Contribution confirmed on-chain",
            message: `Your contribution to ${current.name} (round ${roundNumber}) is confirmed on Solana.`,
            href: `/equbs/${equbId}`,
            dedupeKey: `solpay:${t.signature}`,
          });
        }

        if (ev.name === "payoutreleased") {
          if (await tx.query.payouts.findFirst({ where: eq(payouts.solanaSignature, t.signature) })) continue;
          const roundNumber = Number(ev.data.round) + 1;
          const round = await tx.query.rounds.findFirst({ where: and(eq(rounds.equbId, equbId), eq(rounds.roundNumber, roundNumber)) });
          if (!round || round.status === "paid_out") continue;
          const recipient = await tx.query.equbMembers.findFirst({ where: eq(equbMembers.id, round.recipientMemberId) });
          if (recipient?.walletAddress !== pk(ev.data.recipient)) {
            console.error("[solana] payout recipient mismatch", t.signature);
            continue;
          }
          [current] = await tx.select().from(equbs).where(eq(equbs.id, equbId));
          await recordPayoutAndAdvance(tx, current, round, { method: "solana_program", solanaSignature: t.signature, at: t.blockTime });
          [current] = await tx.select().from(equbs).where(eq(equbs.id, equbId));
        }

        if (ev.name === "equbcancelled" && current.status === "active") {
          [current] = await tx.update(equbs).set({ status: "cancelled", updatedAt: t.blockTime }).where(eq(equbs.id, equbId)).returning();
          await tx.update(rounds).set({ status: "refunded" }).where(and(eq(rounds.equbId, equbId), eq(rounds.roundNumber, Number(ev.data.round) + 1)));
        }

        if (ev.name === "refundclaimed") {
          const member = await tx.query.equbMembers.findFirst({
            where: and(eq(equbMembers.equbId, equbId), eq(equbMembers.walletAddress, pk(ev.data.member))),
          });
          const round = await tx.query.rounds.findFirst({ where: and(eq(rounds.equbId, equbId), eq(rounds.roundNumber, Number(ev.data.round) + 1)) });
          if (member && round) {
            await tx.update(contributions).set({ status: "refunded" }).where(and(eq(contributions.roundId, round.id), eq(contributions.memberId, member.id)));
          }
        }
      }
    }
  });

  // 4) Drift check against authoritative account state.
  const after = await db.query.equbs.findFirst({ where: eq(equbs.id, equbId) });
  const drift: string[] = [];
  const expectedDbStatus = { open: "open", active: "active", completed: "completed", cancelled: "cancelled" }[chainStatus as string];
  if (after && expectedDbStatus && after.status !== expectedDbStatus) drift.push(`status db=${after.status} chain=${chainStatus}`);
  if (after?.status === "active" && after.currentRound !== chain.currentRound + 1) {
    drift.push(`round db=${after.currentRound} chain=${chain.currentRound + 1}`);
  }
  if (drift.length) console.warn("[solana] drift after sync", equbId, drift);

  return {
    status: after?.status ?? equb.status,
    onChain: { status: chainStatus, currentRound: chain.currentRound + 1, members: onChainMembers.length, contributedMask: chain.contributedMask },
    processedSignatures: txs.length,
    drift,
  };
}
