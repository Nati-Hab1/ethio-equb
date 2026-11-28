"use client";

import { useCallback, useEffect, useState } from "react";
import { useConnection } from "@solana/wallet-adapter-react";
import { LAMPORTS_PER_SOL, PublicKey } from "@solana/web3.js";
import { getAccount, getAssociatedTokenAddressSync } from "@solana/spl-token";
import { ExternalLink, RefreshCw } from "lucide-react";
import { formatMoney } from "@/lib/equb/money";
import { explorerAddressUrl, publicSolanaConfig } from "@/lib/solana/config";

/**
 * Read-only devnet balances for a wallet: SOL (fees) and EQUSD (contributions).
 * Reads public chain data only; works for the verified address even when no wallet is connected.
 */
export default function WalletBalances({ address }: { address: string }) {
  const { connection } = useConnection();
  const [state, setState] = useState<{ loading: boolean; sol?: string; equsd?: bigint; error?: string }>({ loading: true });

  const load = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: undefined }));
    try {
      const owner = new PublicKey(address);
      const lamports = await connection.getBalance(owner);
      let equsd = 0n;
      if (publicSolanaConfig.mint) {
        try {
          const ata = getAssociatedTokenAddressSync(new PublicKey(publicSolanaConfig.mint), owner);
          equsd = (await getAccount(connection, ata)).amount;
        } catch {
          equsd = 0n; // no token account yet = zero balance
        }
      }
      setState({ loading: false, sol: (lamports / LAMPORTS_PER_SOL).toLocaleString(undefined, { maximumFractionDigits: 4 }), equsd });
    } catch {
      setState({ loading: false, error: "Could not read balances from Solana. Try again in a moment." });
    }
  }, [address, connection]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="rounded-lg border border-[var(--eq-border)] p-4" data-testid="wallet-balances">
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="m-0 text-[0.8125rem] font-medium text-[var(--eq-heading)]">Balances on Solana {publicSolanaConfig.cluster}</p>
        <button type="button" className="btn btn-ghost btn-sm" onClick={load} disabled={state.loading} aria-label="Refresh balances">
          <RefreshCw size={13} className={state.loading ? "animate-spin" : ""} />
        </button>
      </div>
      {state.error ? (
        <p className="field-error m-0">{state.error}</p>
      ) : (
        <dl className="m-0 grid grid-cols-2 gap-3">
          <div className="rounded-md bg-[#faf9f6] p-3">
            <dt className="text-[0.6875rem] tracking-wide text-[var(--eq-muted)] uppercase">EQUSD (for contributions)</dt>
            <dd className="m-0 mt-1 text-[1rem] font-semibold text-[var(--eq-heading)] tabular">
              {state.equsd === undefined ? "…" : formatMoney(state.equsd, "EQUSD")}
            </dd>
          </div>
          <div className="rounded-md bg-[#faf9f6] p-3">
            <dt className="text-[0.6875rem] tracking-wide text-[var(--eq-muted)] uppercase">SOL (network fees)</dt>
            <dd className="m-0 mt-1 text-[1rem] font-semibold text-[var(--eq-heading)] tabular">{state.sol === undefined ? "…" : `${state.sol} SOL`}</dd>
          </div>
        </dl>
      )}
      <a href={`${explorerAddressUrl(address).replace(/\?/, "/tokens?")}`} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1 text-[0.75rem] text-[var(--eq-primary)]">
        View on Solana Explorer <ExternalLink size={12} />
      </a>
      <p className="help mb-0">EQUSD is a devnet demo token with no real value. Wallet apps may list it as an unknown token.</p>
    </div>
  );
}
