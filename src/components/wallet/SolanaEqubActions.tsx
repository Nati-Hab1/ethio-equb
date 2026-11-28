"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { ExternalLink, RefreshCw } from "lucide-react";
import { useEqubProgram, type ChainEqub, type TxStage } from "./useEqubProgram";
import type { InitParams } from "@/lib/solana/program";
import { explorerTxUrl, shortAddress } from "@/lib/solana/config";
import { formatMoney } from "@/lib/equb/money";

type Props =
  | { mode: "initialize"; equb: ChainEqub; verifiedWallet: string; initParams: InitParams }
  | { mode: "join" | "start" | "sync" | "refund"; equb: ChainEqub; verifiedWallet: string }
  | { mode: "contribute"; equb: ChainEqub; verifiedWallet: string; amount: string }
  | { mode: "payout"; equb: ChainEqub; verifiedWallet: string; recipientWallet: string };

const STAGE_TEXT: Record<TxStage, string> = {
  idle: "",
  signing: "Approve the transaction in your wallet…",
  confirming: "Waiting for Solana confirmation…",
  syncing: "Server is verifying the transaction on-chain…",
  done: "Confirmed on-chain and verified.",
  error: "",
};

const LABEL = {
  initialize: "Create Equb on Solana",
  join: "Join on-chain",
  start: "Start Equb (locks rules on-chain)",
  contribute: "Contribute from wallet",
  payout: "Release payout",
  refund: "Claim refund",
  sync: "Refresh from chain",
};

/** One component for every wallet-signed Equb action, with explicit transaction states. */
export default function SolanaEqubActions(props: Props) {
  const router = useRouter();
  const p = useEqubProgram(props.verifiedWallet || null);
  const [stage, setStage] = useState<TxStage>("idle");
  const [error, setError] = useState<string | null>(null);
  const [sig, setSig] = useState<string | null>(null);
  const [bal, setBal] = useState<bigint | null>(null);
  const busy = stage === "signing" || stage === "confirming" || stage === "syncing";

  useEffect(() => {
    if (props.mode === "contribute" && p.connected) p.tokenBalance(props.equb.mint).then(setBal);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.mode, p.connected, p.publicKey]);

  async function run() {
    setError(null);
    setSig(null);
    try {
      let s: string | undefined;
      switch (props.mode) {
        case "initialize": s = await p.initialize(props.equb.id, props.equb.mint, props.initParams, setStage); break;
        case "join": s = await p.join(props.equb, setStage); break;
        case "start": s = await p.start(props.equb, setStage); break;
        case "contribute": s = await p.contribute(props.equb, setStage); break;
        case "payout": s = await p.releasePayout(props.equb, props.recipientWallet, setStage); break;
        case "refund": s = await p.claimRefund(props.equb, setStage); break;
        case "sync": setStage("syncing"); await p.sync(props.equb.id); setStage("done"); break;
      }
      if (s) setSig(s);
      router.refresh();
    } catch (e) {
      setStage("error");
      const msg = (e as Error).message ?? "Transaction failed";
      setError(/User rejected/i.test(msg) ? "You cancelled the request in your wallet." : msg);
    }
  }

  if (props.mode === "sync") {
    return (
      <button type="button" className="btn btn-outline btn-sm" onClick={run} disabled={busy}>
        <RefreshCw size={13} className={busy ? "animate-spin" : ""} /> {busy ? "Reading chain…" : LABEL.sync}
      </button>
    );
  }

  const insufficient = props.mode === "contribute" && bal !== null && bal < BigInt(props.amount);
  return (
    <div className="space-y-3" data-testid={`solana-${props.mode}`}>
      {!p.connected ? (
        <div className="flex flex-wrap items-center gap-3">
          <WalletMultiButton />
          <span className="text-[0.75rem] text-[var(--eq-muted)]">Connect {shortAddress(props.verifiedWallet)} to continue.</span>
        </div>
      ) : (
        <>
          {props.mode === "contribute" && (
            <p className="m-0 text-[0.8125rem]">
              Amount: <strong>{formatMoney(BigInt(props.amount), "EQUSD")}</strong> · Wallet balance:{" "}
              <strong className={insufficient ? "text-[var(--eq-danger)]" : ""}>{bal === null ? "…" : formatMoney(bal, "EQUSD")}</strong>
            </p>
          )}
          {props.mode === "payout" && (
            <p className="m-0 text-[0.8125rem]">The program sends the full pot to the scheduled recipient ({shortAddress(props.recipientWallet)}). You only pay the network fee.</p>
          )}
          <button type="button" className="btn btn-primary" onClick={run} disabled={busy || insufficient}>
            {busy ? "Working…" : LABEL[props.mode]}
          </button>
          {insufficient && <p className="field-error m-0">Not enough EQUSD. See the demo guide for how to get devnet test tokens.</p>}
        </>
      )}
      {stage !== "idle" && stage !== "error" && <p role="status" className="help m-0">{STAGE_TEXT[stage]}</p>}
      {sig && (
        <a href={explorerTxUrl(sig)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[0.75rem] text-[var(--eq-primary)]">
          View on Solana Explorer <ExternalLink size={12} />
        </a>
      )}
      {error && <p role="alert" className="field-error m-0">{error}</p>}
    </div>
  );
}
