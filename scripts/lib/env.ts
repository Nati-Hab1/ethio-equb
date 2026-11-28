/** Shared script bootstrap: loads .env.local, Solana connection and the deployer keypair (never printed). */
import { config } from "dotenv";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Connection, Keypair } from "@solana/web3.js";

config({ path: ".env.local", quiet: true });
config({ quiet: true });

export function rpcUrl() {
  return process.env.SOLANA_RPC_URL || process.env.NEXT_PUBLIC_SOLANA_RPC_URL || "https://api.devnet.solana.com";
}

export function connection() {
  return new Connection(rpcUrl(), "confirmed");
}

/** Deployer / mint authority keypair from SOLANA_KEYPAIR or the Solana CLI default path. */
export function deployer(): Keypair {
  const p = process.env.SOLANA_KEYPAIR || path.join(os.homedir(), ".config/solana/id.json");
  return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(p, "utf8"))));
}

export function cluster() {
  return process.env.NEXT_PUBLIC_SOLANA_CLUSTER || "devnet";
}

export function explorer(kind: "tx" | "address", id: string) {
  const c = cluster();
  const q = c === "localnet" ? `?cluster=custom&customUrl=${encodeURIComponent(rpcUrl())}` : `?cluster=${c}`;
  return `https://explorer.solana.com/${kind}/${id}${q}`;
}

/** Devnet-only demo keypairs live in .demo-wallets/ (gitignored). */
export function demoKeypair(name: string): Keypair {
  const dir = ".demo-wallets";
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${name}.json`);
  if (fs.existsSync(file)) return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(file, "utf8"))));
  const kp = Keypair.generate();
  fs.writeFileSync(file, JSON.stringify(Array.from(kp.secretKey)), { mode: 0o600 });
  return kp;
}

export function assertNotMainnet() {
  if (/mainnet/i.test(rpcUrl()) || cluster() === "mainnet-beta") {
    throw new Error("Refusing to run against mainnet. Equb scripts are devnet/localnet only.");
  }
}
