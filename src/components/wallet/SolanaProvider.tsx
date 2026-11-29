"use client";

/**
 * Solana wallet context. Phantom, Solflare and any Wallet Standard wallet are
 * discovered automatically, so no wallet-specific adapters are bundled.
 * A wallet is only needed to create, join or contribute; browsing and the AI assistant work without one.
 */
import { useMemo } from "react";
import { ConnectionProvider, WalletProvider } from "@solana/wallet-adapter-react";
import { WalletModalProvider } from "@solana/wallet-adapter-react-ui";
import { publicSolanaConfig } from "@/lib/solana/config";
import "@solana/wallet-adapter-react-ui/styles.css";

export default function SolanaProvider({ children }: { children: React.ReactNode }) {
  const endpoint = publicSolanaConfig.rpcUrl;
  const wallets = useMemo(() => [], []);
  return (
    <ConnectionProvider endpoint={endpoint} config={{ commitment: "confirmed" }}>
      <WalletProvider wallets={wallets} autoConnect>
        <WalletModalProvider>{children}</WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}
