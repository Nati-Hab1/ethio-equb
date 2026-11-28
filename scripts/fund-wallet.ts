/**
 * Give a wallet EQUSD demo tokens (and a little SOL for fees when possible).
 *   npm run solana:fund -- <WALLET_ADDRESS> [amount=500]
 * Devnet/localnet only. The deployer keypair must be the EQUSD mint authority.
 */
import { LAMPORTS_PER_SOL, PublicKey, SystemProgram, Transaction, sendAndConfirmTransaction } from "@solana/web3.js";
import { getOrCreateAssociatedTokenAccount, mintTo } from "@solana/spl-token";
import { assertNotMainnet, connection, deployer, explorer } from "./lib/env";

async function main() {
  assertNotMainnet();
  const [addr, amountArg = "500"] = process.argv.slice(2);
  if (!addr) throw new Error("Usage: npm run solana:fund -- <WALLET_ADDRESS> [amount]");
  const mintAddr = process.env.NEXT_PUBLIC_EQUB_TOKEN_MINT;
  if (!mintAddr) throw new Error("NEXT_PUBLIC_EQUB_TOKEN_MINT is not set");
  const conn = connection();
  const payer = deployer();
  const owner = new PublicKey(addr);
  const mint = new PublicKey(mintAddr);
  const ata = await getOrCreateAssociatedTokenAccount(conn, payer, mint, owner);
  const sig = await mintTo(conn, payer, mint, ata.address, payer, BigInt(Math.round(Number(amountArg))) * 1_000_000n);
  console.log(`Minted ${amountArg} EQUSD to ${addr}\n  ${explorer("tx", sig)}`);
  const bal = await conn.getBalance(owner);
  if (bal < 0.05 * LAMPORTS_PER_SOL && (await conn.getBalance(payer.publicKey)) > 0.2 * LAMPORTS_PER_SOL) {
    const s = await sendAndConfirmTransaction(conn, new Transaction().add(SystemProgram.transfer({ fromPubkey: payer.publicKey, toPubkey: owner, lamports: 0.1 * LAMPORTS_PER_SOL })), [payer]);
    console.log(`Sent 0.1 SOL for fees\n  ${explorer("tx", s)}`);
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
