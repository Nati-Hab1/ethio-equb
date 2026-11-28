"use client";

/**
 * Wallet-side Equb actions. Flow for every action:
 *   build instruction(s) -> wallet signs & sends -> wait for "confirmed"
 *   -> POST /api/solana/sync { equbId, signature } so the SERVER reads the
 *      transaction and the on-chain account and updates Postgres.
 * The browser never tells the server "this succeeded"; it only provides a hint.
 */
import { useCallback, useMemo } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { PublicKey, Transaction, type TransactionInstruction } from "@solana/web3.js";
import { getAccount, getAssociatedTokenAddressSync } from "@solana/spl-token";
import {
  buildClaimRefundIx,
  buildContributeIx,
  buildInitializeIxs,
  buildJoinIx,
  buildReleaseIxs,
  buildSetOrderIx,
  buildStartIx,
  getProgram,
  type InitParams,
} from "@/lib/solana/program";

export type ChainEqub = { id: string; solanaAddress: string; mint: string; currentRound: number };
export type TxStage = "idle" | "signing" | "confirming" | "syncing" | "done" | "error";

export function useEqubProgram(verifiedWallet: string | null) {
  const { connection } = useConnection();
  const wallet = useWallet();
  const program = useMemo(() => getProgram(connection), [connection]);

  /** Ensure the connected wallet is the one the server verified (prevents acting from an unlinked wallet). */
  const requireWallet = useCallback(() => {
    const pk = wallet.publicKey;
    if (!pk || !wallet.connected) throw new Error("Connect your wallet first.");
    if (verifiedWallet && pk.toBase58() !== verifiedWallet) {
      throw new Error(`Switch to your verified wallet ${verifiedWallet.slice(0, 4)}…${verifiedWallet.slice(-4)}.`);
    }
    return pk;
  }, [wallet.publicKey, wallet.connected, verifiedWallet]);

  const sendAndSync = useCallback(
    async (equbId: string, ixs: TransactionInstruction[], onStage?: (s: TxStage) => void) => {
      const payer = requireWallet();
      onStage?.("signing");
      const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash("confirmed");
      const tx = new Transaction({ feePayer: payer, blockhash, lastValidBlockHeight }).add(...ixs);
      const signature = await wallet.sendTransaction(tx, connection, { preflightCommitment: "confirmed" });
      onStage?.("confirming");
      const res = await connection.confirmTransaction({ signature, blockhash, lastValidBlockHeight }, "confirmed");
      if (res.value.err) throw new Error("Transaction failed on-chain.");
      onStage?.("syncing");
      const sync = await fetch("/api/solana/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ equbId, signature }),
      });
      const json = await sync.json();
      if (!sync.ok) throw new Error(json.error ?? "Server could not verify the transaction.");
      onStage?.("done");
      return signature;
    },
    [connection, wallet, requireWallet],
  );

  return {
    connected: wallet.connected,
    publicKey: wallet.publicKey,
    async tokenBalance(mint: string): Promise<bigint | null> {
      if (!wallet.publicKey) return null;
      try {
        const ata = getAssociatedTokenAddressSync(new PublicKey(mint), wallet.publicKey);
        return (await getAccount(connection, ata)).amount;
      } catch {
        return 0n;
      }
    },
    async initialize(equbId: string, mint: string, params: InitParams, onStage?: (s: TxStage) => void) {
      const organizer = requireWallet();
      const { ixs } = await buildInitializeIxs(program, organizer, new PublicKey(mint), params);
      return sendAndSync(equbId, ixs, onStage);
    },
    async join(e: ChainEqub, onStage?: (s: TxStage) => void) {
      const member = requireWallet();
      return sendAndSync(e.id, [await buildJoinIx(program, member, new PublicKey(e.solanaAddress))], onStage);
    },
    async setPayoutOrder(e: ChainEqub, wallets: string[], onStage?: (s: TxStage) => void) {
      const organizer = requireWallet();
      if (wallets.some((w) => !w)) throw new Error("Every member needs an on-chain wallet.");
      const ix = await buildSetOrderIx(program, organizer, new PublicKey(e.solanaAddress), wallets.map((w) => new PublicKey(w)));
      return sendAndSync(e.id, [ix], onStage);
    },
    async start(e: ChainEqub, onStage?: (s: TxStage) => void) {
      const organizer = requireWallet();
      return sendAndSync(e.id, [await buildStartIx(program, organizer, new PublicKey(e.solanaAddress))], onStage);
    },
    async contribute(e: ChainEqub, onStage?: (s: TxStage) => void) {
      const member = requireWallet();
      // DB rounds are 1-based; on-chain rounds are 0-based.
      const ix = await buildContributeIx(program, member, new PublicKey(e.solanaAddress), new PublicKey(e.mint), e.currentRound - 1);
      return sendAndSync(e.id, [ix], onStage);
    },
    async releasePayout(e: ChainEqub, recipient: string, onStage?: (s: TxStage) => void) {
      const caller = requireWallet();
      const ixs = await buildReleaseIxs(program, caller, new PublicKey(e.solanaAddress), new PublicKey(e.mint), new PublicKey(recipient), e.currentRound - 1);
      return sendAndSync(e.id, ixs, onStage);
    },
    async claimRefund(e: ChainEqub, onStage?: (s: TxStage) => void) {
      const member = requireWallet();
      const ix = await buildClaimRefundIx(program, member, new PublicKey(e.solanaAddress), new PublicKey(e.mint), e.currentRound - 1);
      return sendAndSync(e.id, [ix], onStage);
    },
    async sync(equbId: string) {
      const res = await fetch("/api/solana/sync", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ equbId }) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Sync failed");
      return json;
    },
  };
}
