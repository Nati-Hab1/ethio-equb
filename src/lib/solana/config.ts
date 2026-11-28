/**
 * Public Solana configuration (safe for the browser: no secrets).
 * The server may use a private RPC via SOLANA_RPC_URL (see serverRpcUrl()).
 */
export type Cluster = "devnet" | "localnet" | "testnet";

const cluster = (process.env.NEXT_PUBLIC_SOLANA_CLUSTER ?? "devnet") as Cluster;

export const publicSolanaConfig = {
  cluster,
  rpcUrl:
    process.env.NEXT_PUBLIC_SOLANA_RPC_URL ??
    (cluster === "localnet" ? "http://127.0.0.1:8899" : "https://api.devnet.solana.com"),
  programId: process.env.NEXT_PUBLIC_EQUB_PROGRAM_ID ?? "",
  mint: process.env.NEXT_PUBLIC_EQUB_TOKEN_MINT ?? "",
  /** The demo SPL token used by Solana Equbs (6 decimals, devnet only). */
  tokenSymbol: "EQUSD",
  tokenDecimals: 6,
};

export function solanaConfigured(): boolean {
  return !!publicSolanaConfig.programId && !!publicSolanaConfig.mint;
}

export function explorerTxUrl(signature: string): string {
  const c = publicSolanaConfig.cluster;
  const q = c === "localnet" ? `?cluster=custom&customUrl=${encodeURIComponent(publicSolanaConfig.rpcUrl)}` : `?cluster=${c}`;
  return `https://explorer.solana.com/tx/${signature}${q}`;
}

export function explorerAddressUrl(address: string): string {
  const c = publicSolanaConfig.cluster;
  const q = c === "localnet" ? `?cluster=custom&customUrl=${encodeURIComponent(publicSolanaConfig.rpcUrl)}` : `?cluster=${c}`;
  return `https://explorer.solana.com/address/${address}${q}`;
}

export function shortAddress(a: string, n = 4): string {
  return a.length > 2 * n + 3 ? `${a.slice(0, n)}…${a.slice(-n)}` : a;
}
