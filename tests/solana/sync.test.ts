/**
 * End-to-end: real Equb program on a local solana-test-validator  ->  server
 * verification/sync (src/lib/solana/sync.ts)  ->  Postgres (PGlite, real migrations).
 *
 * Run with: npm run test:solana   (starts the validator with the built program)
 */
import { beforeAll, describe, expect, it } from "vitest";
import { Connection, Keypair, LAMPORTS_PER_SOL, PublicKey, SystemProgram, Transaction, sendAndConfirmTransaction, type TransactionInstruction } from "@solana/web3.js";
import { createMint, getAccount, getOrCreateAssociatedTokenAccount, mintTo } from "@solana/spl-token";
import { and, eq } from "drizzle-orm";
import { createTestDb, createUser } from "../helpers/db";
import * as schema from "@/lib/db/schema";
import { createEqubSchema } from "@/lib/validation/schemas";

const RPC = "http://127.0.0.1:8899";
process.env.NEXT_PUBLIC_SOLANA_CLUSTER = "localnet";
process.env.NEXT_PUBLIC_SOLANA_RPC_URL = RPC;
process.env.SOLANA_RPC_URL = RPC;
process.env.NEXT_PUBLIC_EQUB_PROGRAM_ID = "FFibFJ1gkF7Zpot6YvBuCYW1UyLXiSeTb3SZHp9s1sxM";

const conn = new Connection(RPC, "confirmed");
const AMOUNT = "25"; // EQUSD

let program: typeof import("@/lib/solana/program");
let sync: typeof import("@/lib/solana/sync");
let svc: typeof import("@/lib/equb/service");
let db: Awaited<ReturnType<typeof createTestDb>>;
let mint: PublicKey;
const payer = Keypair.generate();

async function airdrop(pk: PublicKey) {
  const sig = await conn.requestAirdrop(pk, 5 * LAMPORTS_PER_SOL);
  await conn.confirmTransaction(sig, "confirmed");
}
async function send(ixs: TransactionInstruction[], signer: Keypair) {
  return sendAndConfirmTransaction(conn, new Transaction().add(...ixs), [signer], { commitment: "confirmed" });
}

/** App user + devnet keypair + verified wallet row + EQUSD balance. */
async function appMember(name: string) {
  const kp = Keypair.generate();
  await airdrop(kp.publicKey);
  const ata = await getOrCreateAssociatedTokenAccount(conn, payer, mint, kp.publicKey);
  await mintTo(conn, payer, mint, ata.address, payer, 1_000_000_000n);
  const user = await createUser(db, name);
  await db.insert(schema.wallets).values({ userId: user.id, address: kp.publicKey.toBase58(), verified: true, verifiedAt: new Date() });
  return { kp, user, ata: ata.address };
}

beforeAll(async () => {
  db = await createTestDb();
  await airdrop(payer.publicKey);
  mint = await createMint(conn, payer, payer.publicKey, null, 6);
  process.env.NEXT_PUBLIC_EQUB_TOKEN_MINT = mint.toBase58();
  program = await import("@/lib/solana/program");
  sync = await import("@/lib/solana/sync");
  svc = await import("@/lib/equb/service");
}, 60_000);

describe("Solana Equb: chain -> server verification -> database", () => {
  it("mirrors a full on-chain round and rejects forged hints", async () => {
    const org = await appMember("Organizer Solana");
    const a = await appMember("Member A");
    const b = await appMember("Member B");
    const p = program.getProgram(conn);

    const equb = await svc.createEqub(
      org.user,
      createEqubSchema.parse({ name: "Devnet Circle", paymentModel: "solana_spl", contributionAmount: AMOUNT, frequency: "weekly", maxMembers: 3, startDate: "2026-12-01" }),
      org.kp.publicKey.toBase58(),
    );
    expect(equb.status).toBe("pending_chain");

    // initialize + organizer join (one tx), signed by organizer's wallet
    const init = await program.buildInitializeIxs(p, org.kp.publicKey, mint, {
      seed: equb.solanaEqubSeed!.toString(),
      contributionAmount: equb.contributionAmount.toString(),
      maxMembers: 3,
      frequency: "weekly",
      graceDays: 0,
    });
    const initSig = await send(init.ixs, org.kp);
    let r = await sync.syncEqubFromChain(org.user, equb.id, initSig);
    expect(r.status).toBe("open");

    // Forged hint: a real, successful transaction that has nothing to do with this Equb.
    const unrelated = await send([SystemProgram.transfer({ fromPubkey: a.kp.publicKey, toPubkey: b.kp.publicKey, lamports: 1000 })], a.kp);
    await expect(sync.syncEqubFromChain(a.user, equb.id, unrelated)).rejects.toThrow(/does not belong/);

    for (const m of [a, b]) await send([await program.buildJoinIx(p, m.kp.publicKey, init.equb)], m.kp);
    r = await sync.syncEqubFromChain(org.user, equb.id);
    const members = await db.select().from(schema.equbMembers).where(eq(schema.equbMembers.equbId, equb.id));
    expect(members.map((m) => m.payoutPosition).sort()).toEqual([1, 2, 3]);

    await send([await program.buildStartIx(p, org.kp.publicKey, init.equb)], org.kp);
    r = await sync.syncEqubFromChain(org.user, equb.id);
    expect(r.status).toBe("active");

    // Two of three contribute: round must NOT be payout-ready in the DB.
    const contribSigs: string[] = [];
    for (const m of [org, a]) contribSigs.push(await send([await program.buildContributeIx(p, m.kp.publicKey, init.equb, mint, 0)], m.kp));
    await sync.syncEqubFromChain(a.user, equb.id, contribSigs[1]);
    let round1 = await db.query.rounds.findFirst({ where: and(eq(schema.rounds.equbId, equb.id), eq(schema.rounds.roundNumber, 1)) });
    expect(round1!.status).toBe("collecting");
    expect(round1!.confirmedAmount).toBe(50_000_000n);

    await send([await program.buildContributeIx(p, b.kp.publicKey, init.equb, mint, 0)], b.kp);
    await sync.syncEqubFromChain(b.user, equb.id);
    round1 = await db.query.rounds.findFirst({ where: eq(schema.rounds.id, round1!.id) });
    expect(round1!.status).toBe("payout_ready");
    const vault = await getAccount(conn, program.deriveVaultPda(init.equb));
    expect(vault.amount).toBe(75_000_000n); // funds are in the PDA-owned vault

    // Member B releases; organizer (position 1) receives the pot.
    const before = (await getAccount(conn, org.ata)).amount;
    const paySig = await send(await program.buildReleaseIxs(p, b.kp.publicKey, init.equb, mint, org.kp.publicKey, 0), b.kp);
    r = await sync.syncEqubFromChain(b.user, equb.id, paySig);
    expect((await getAccount(conn, org.ata)).amount - before).toBe(75_000_000n);

    const payout = await db.query.payouts.findFirst({ where: eq(schema.payouts.equbId, equb.id) });
    expect(payout!.solanaSignature).toBe(paySig);
    expect(payout!.method).toBe("solana_program");
    const after = await db.query.equbs.findFirst({ where: eq(schema.equbs.id, equb.id) });
    expect(after!.currentRound).toBe(2);
    expect(r.drift).toEqual([]);

    // Idempotent: syncing again changes nothing.
    await sync.syncEqubFromChain(org.user, equb.id);
    expect(await db.$count(schema.payments, eq(schema.payments.provider, "solana"))).toBe(3);
    expect(await db.$count(schema.payouts, eq(schema.payouts.equbId, equb.id))).toBe(1);

    // Evidence for docs (signatures are public devnet/localnet data).
    console.log(JSON.stringify({ equbPda: init.equb.toBase58(), initSig, contribSigs, paySig }, null, 2));
  }, 120_000);
});
