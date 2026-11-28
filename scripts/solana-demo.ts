/**
 * Reproducible on-chain demo: a 4-member Solana Equb runs one full round
 * (+ part of round 2) through the REAL program, and the app database is filled
 * ONLY via the server's chain sync (src/lib/solana/sync.ts).
 *
 *   npm run demo:solana -- [--organizer-email you@example.com]
 *
 * --organizer-email: an existing app user (sign in once first) becomes the
 *   organizer, so you can see the Equb in your own dashboard. Their demo
 *   wallet keypair is saved in .demo-wallets/organizer.json (devnet only;
 *   import it into Phantom to sign from the browser).
 * Members 2-4 are seeded demo users (marked "Demo data" in the UI); their
 * transactions are nevertheless real Solana transactions.
 *
 * --resume-equb <id>: continue an existing demo Equb (re-sync, then round-2
 *   contributions) e.g. after a public-RPC rate limit interrupted a run.
 *
 * Writes docs/evidence/solana-demo-<cluster>.json with every signature.
 */
import fs from "node:fs";
import bs58 from "bs58";
import nacl from "tweetnacl";
import { LAMPORTS_PER_SOL, PublicKey, SystemProgram, Transaction, sendAndConfirmTransaction, type Keypair, type TransactionInstruction } from "@solana/web3.js";
import { getOrCreateAssociatedTokenAccount, mintTo } from "@solana/spl-token";
import { eq } from "drizzle-orm";
import { assertNotMainnet, cluster, connection, deployer, demoKeypair, explorer } from "./lib/env";

async function main() {
  assertNotMainnet();
  const { getDb } = await import("@/lib/db/client");
  const schema = await import("@/lib/db/schema");
  const program = await import("@/lib/solana/program");
  const { syncEqubFromChain } = await import("@/lib/solana/sync");
  const { createEqub } = await import("@/lib/equb/service");
  const { createEqubSchema } = await import("@/lib/validation/schemas");
  const { createWalletChallenge, verifyWalletChallenge } = await import("@/lib/solana/wallet-verification");

  const db = getDb();
  const conn = connection();
  const payer = deployer();
  const mint = new PublicKey(process.env.NEXT_PUBLIC_EQUB_TOKEN_MINT ?? "");
  const emailIdx = process.argv.indexOf("--organizer-email");
  const organizerEmail = emailIdx > 0 ? process.argv[emailIdx + 1] : null;
  const evidence: Record<string, unknown> = { cluster: cluster(), programId: program.programId().toBase58(), mint: mint.toBase58(), steps: [] as unknown[] };
  const step = (name: string, signature: string) => {
    (evidence.steps as unknown[]).push({ name, signature, explorer: explorer("tx", signature) });
    console.log(`✓ ${name}\n    ${explorer("tx", signature)}`);
  };
  const send = (ixs: TransactionInstruction[], signer: Keypair) =>
    sendAndConfirmTransaction(conn, new Transaction().add(...ixs), [signer], { commitment: "confirmed" });

  // ---- participants: app users + keypairs + REAL signed wallet verification
  const people = [
    { key: "organizer", name: "Selam Tesfaye (demo)" },
    { key: "member-2", name: "Abel Girma (demo)" },
    { key: "member-3", name: "Meron Alemu (demo)" },
    { key: "member-4", name: "Yared Bekele (demo)" },
  ];
  const parts = [];
  for (const [i, p] of people.entries()) {
    const kp = demoKeypair(p.key);
    let user = i === 0 && organizerEmail ? await db.query.users.findFirst({ where: eq(schema.users.email, organizerEmail) }) : undefined;
    if (i === 0 && organizerEmail && !user) throw new Error(`No app user with email ${organizerEmail}. Sign in once first.`);
    if (!user) {
      [user] = await db
        .insert(schema.users)
        .values({ clerkUserId: `demo_${p.key}`, fullName: p.name, email: `${p.key}@demo.equb.invalid`, isDemo: true })
        .onConflictDoUpdate({ target: schema.users.clerkUserId, set: { fullName: p.name } })
        .returning();
    }
    // Fund: SOL for fees + EQUSD for contributions.
    if ((await conn.getBalance(kp.publicKey)) < 0.05 * LAMPORTS_PER_SOL) {
      await send([SystemProgram.transfer({ fromPubkey: payer.publicKey, toPubkey: kp.publicKey, lamports: 0.1 * LAMPORTS_PER_SOL })], payer);
    }
    const ata = await getOrCreateAssociatedTokenAccount(conn, payer, mint, kp.publicKey);
    await mintTo(conn, payer, mint, ata.address, payer, 200_000_000n);
    // Wallet ownership proof through the same code path the browser uses.
    const existing = await db.query.wallets.findFirst({ where: eq(schema.wallets.address, kp.publicKey.toBase58()) });
    if (!existing?.verified) {
      const ch = await createWalletChallenge(user, kp.publicKey.toBase58(), "equb-demo-script");
      const sig = bs58.encode(nacl.sign.detached(new TextEncoder().encode(ch.message), kp.secretKey));
      await verifyWalletChallenge(user, kp.publicKey.toBase58(), ch.nonce, sig);
    }
    parts.push({ kp, user });
  }
  const [org, ...members] = parts;

  const resumeIdx = process.argv.indexOf("--resume-equb");
  const resumeId = resumeIdx > 0 ? process.argv[resumeIdx + 1] : null;
  const evidenceFile = `docs/evidence/solana-demo-${cluster()}.json`;
  const p = program.getProgram(conn);
  let equbId: string;
  let equbPda: PublicKey;
  if (resumeId) {
    const existing = await db.query.equbs.findFirst({ where: eq(schema.equbs.id, resumeId) });
    if (!existing?.solanaAddress) throw new Error("Equb to resume not found or not on-chain");
    Object.assign(evidence, JSON.parse(fs.readFileSync(evidenceFile, "utf8")));
    equbId = existing.id;
    equbPda = new PublicKey(existing.solanaAddress);
    const r = await syncEqubFromChain(org.user, equbId);
    console.log(`Resumed ${equbId}: chain round ${r.onChain?.currentRound}, drift ${JSON.stringify(r.drift)}`);
  } else {
    // ---- create in app (pending_chain), then on chain
    const equb = await createEqub(
      org.user,
      createEqubSchema.parse({
        name: "Bole Devnet Circle",
        description: "Four friends saving 25 EQUSD a week on Solana devnet. Demo Equb created by scripts/solana-demo.ts.",
        rules: "25 EQUSD each week. Payout order fixed at start. Any member may release a fully funded round.",
        paymentModel: "solana_spl",
        contributionAmount: "25",
        frequency: "weekly",
        maxMembers: 4,
        graceDays: 1,
        startDate: new Date(Date.now() + 3600_000).toISOString(),
      }),
      org.kp.publicKey.toBase58(),
    );
    await db.update(schema.equbs).set({ isDemo: true }).where(eq(schema.equbs.id, equb.id));
    const init = await program.buildInitializeIxs(p, org.kp.publicKey, mint, {
      seed: equb.solanaEqubSeed!.toString(), contributionAmount: equb.contributionAmount.toString(), maxMembers: 4, frequency: "weekly", graceDays: 1,
    });
    evidence.equbPda = init.equb.toBase58();
    evidence.vault = program.deriveVaultPda(init.equb).toBase58();
    const sync = (sig?: string) => syncEqubFromChain(org.user, equb.id, sig);

    let s = await send(init.ixs, org.kp); step("initialize_equb + organizer join_equb", s); await sync(s);
    for (const m of members) { s = await send([await program.buildJoinIx(p, m.kp.publicKey, init.equb)], m.kp); step(`join_equb (${m.user.fullName})`, s); }
    await sync();
    s = await send([await program.buildStartIx(p, org.kp.publicKey, init.equb)], org.kp); step("start_equb", s); await sync(s);

    for (const m of parts) { s = await send([await program.buildContributeIx(p, m.kp.publicKey, init.equb, mint, 0)], m.kp); step(`contribute round 1 (${m.user.fullName})`, s); }
    await sync();
    // Member 3 releases; organizer (position 1) receives 100 EQUSD.
    s = await send(await program.buildReleaseIxs(p, members[1].kp.publicKey, init.equb, mint, org.kp.publicKey, 0), members[1].kp);
    step("release_payout round 1 -> organizer (triggered by member 3)", s);
    await sync(s);

    equbId = equb.id;
    equbPda = init.equb;
    evidence.equbId = equb.id;
    fs.mkdirSync("docs/evidence", { recursive: true });
    fs.writeFileSync(evidenceFile, JSON.stringify(evidence, null, 2));
  }
  const sync = (sig?: string) => syncEqubFromChain(org.user, equbId, sig);
  let s: string;
  // Round 2 in progress: two of four contributed.
  for (const m of [members[0], members[2]]) { s = await send([await program.buildContributeIx(p, m.kp.publicKey, equbPda, mint, 1)], m.kp); step(`contribute round 2 (${m.user.fullName})`, s); }
  const final = await sync();
  evidence.finalSync = final;
  evidence.generatedAt = new Date().toISOString();

  fs.mkdirSync("docs/evidence", { recursive: true });
  fs.writeFileSync(evidenceFile, JSON.stringify(evidence, null, 2));
  console.log(`\nEqub ${equbId} is now in round ${final.onChain?.currentRound}. Evidence: docs/evidence/solana-demo-${cluster()}.json`);
  process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(1); });
