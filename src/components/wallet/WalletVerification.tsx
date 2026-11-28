"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import bs58 from "bs58";
import { useWallet } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { CheckCircle2, ShieldCheck } from "lucide-react";
import { formatDate } from "@/lib/format";
import { shortAddress } from "@/lib/solana/config";
import WalletBalances from "./WalletBalances";

/**
 * Connect (Phantom / Solflare / any Wallet Standard wallet) and prove ownership
 * by signing a server-issued, single-use, expiring message. No transaction, no fee.
 */
export default function WalletVerification({ verifiedAddress, verifiedAt }: { verifiedAddress: string | null; verifiedAt: string | null }) {
  const router = useRouter();
  const { publicKey, signMessage, connected } = useWallet();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const current = publicKey?.toBase58();
  const alreadyVerified = !!current && current === verifiedAddress;

  async function verify() {
    if (!current || !signMessage) return setMsg({ tone: "err", text: "This wallet does not support message signing." });
    setBusy(true);
    setMsg(null);
    try {
      const ch = await fetch("/api/wallet/challenge", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ address: current }) });
      const challenge = await ch.json();
      if (!ch.ok) throw new Error(challenge.error);
      const signature = await signMessage(new TextEncoder().encode(challenge.message));
      const vr = await fetch("/api/wallet/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address: current, nonce: challenge.nonce, signature: bs58.encode(signature) }),
      });
      const verified = await vr.json();
      if (!vr.ok) throw new Error(verified.error);
      setMsg({ tone: "ok", text: "Wallet verified." });
      router.refresh();
    } catch (e) {
      setMsg({ tone: "err", text: (e as Error).message || "Verification cancelled." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      {verifiedAddress ? (
        <div className="flex items-start gap-2.5 rounded-lg bg-[var(--eq-success-soft)] px-4 py-3 text-[0.8125rem]">
          <ShieldCheck size={17} className="mt-0.5 text-[var(--eq-success)]" aria-hidden />
          <div>
            <p className="m-0 font-medium text-[var(--eq-heading)]">Verified wallet <span className="font-mono" data-testid="verified-wallet">{shortAddress(verifiedAddress, 6)}</span></p>
            <p className="m-0 text-[0.75rem] text-[var(--eq-muted)]">Ownership proven by signature on {formatDate(verifiedAt ? new Date(verifiedAt) : null, true)}.</p>
          </div>
        </div>
      ) : (
        <p className="m-0 text-[0.8125rem]">No verified wallet yet. You only need one to create, join or contribute to Solana Equbs.</p>
      )}
      {verifiedAddress && <WalletBalances address={verifiedAddress} />}
      <div className="flex flex-wrap items-center gap-3">
        <WalletMultiButton />
        {connected && !alreadyVerified && (
          <button type="button" className="btn btn-primary" disabled={busy} onClick={verify}>
            {busy ? "Waiting for signature…" : verifiedAddress ? "Verify this wallet instead" : "Verify ownership"}
          </button>
        )}
        {alreadyVerified && <span className="inline-flex items-center gap-1 text-[0.8125rem] text-[var(--eq-success)]"><CheckCircle2 size={15} /> Connected wallet is verified</span>}
      </div>
      {msg && <p role="status" className={msg.tone === "ok" ? "help m-0 text-[var(--eq-success)]" : "field-error m-0"}>{msg.text}</p>}
      <p className="help m-0">Equb never asks for your seed phrase or private key and never stores keys. Use a devnet wallet: in Phantom/Solflare switch the network to Devnet.</p>
    </div>
  );
}
