/**
 * Creates the EQUSD demo SPL token (6 decimals) on devnet/localnet.
 * The deployer keypair is the mint authority. Prints the env line to add.
 *   npm run solana:setup-token
 */
import fs from "node:fs";
import { createMint } from "@solana/spl-token";
import { assertNotMainnet, cluster, connection, deployer, explorer } from "./lib/env";

async function main() {
  assertNotMainnet();
  const conn = connection();
  const payer = deployer();
  const mint = await createMint(conn, payer, payer.publicKey, null, 6);
  const out = { cluster: cluster(), mint: mint.toBase58(), decimals: 6, symbol: "EQUSD", mintAuthority: payer.publicKey.toBase58(), explorer: explorer("address", mint.toBase58()), createdAt: new Date().toISOString() };
  fs.mkdirSync("docs/evidence", { recursive: true });
  fs.writeFileSync(`docs/evidence/solana-token-${cluster()}.json`, JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
  console.log(`\nAdd to .env.local:\nNEXT_PUBLIC_EQUB_TOKEN_MINT=${out.mint}`);
}
main().catch((e) => { console.error(e); process.exit(1); });
