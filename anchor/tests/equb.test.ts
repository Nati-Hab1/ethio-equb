/**
 * Equb program tests — run by `anchor test` against a local solana-test-validator
 * with the freshly built program deployed. Every financial/security rule in
 * programs/equb/src/lib.rs has at least one positive and one negative test.
 */
import { beforeAll, describe, expect, it } from "vitest";
import * as anchor from "@anchor-lang/core";
import { BN, Program } from "@anchor-lang/core";
import {
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  Transaction,
} from "@solana/web3.js";
import {
  TOKEN_PROGRAM_ID,
  createMint,
  getAccount,
  getOrCreateAssociatedTokenAccount,
  mintTo,
  createAccount,
} from "@solana/spl-token";
import type { Equb } from "../target/types/equb";
import idl from "../target/idl/equb.json";

const provider = anchor.AnchorProvider.env();
anchor.setProvider(provider);
const program = new Program<Equb>(idl as Equb, provider);
const conn = provider.connection;
const payer = (provider.wallet as anchor.Wallet).payer;

const AMOUNT = 25_000_000n; // 25 EQUSD (6 decimals)
const DECIMALS = 6;

let mint: PublicKey;
let fakeMint: PublicKey;

type Member = { kp: Keypair; ata: PublicKey };

async function fund(kp: Keypair) {
  const sig = await conn.requestAirdrop(kp.publicKey, 2 * LAMPORTS_PER_SOL);
  await conn.confirmTransaction(sig, "confirmed");
}

async function newMember(tokens = 1_000_000_000n): Promise<Member> {
  const kp = Keypair.generate();
  await fund(kp);
  const ata = (await getOrCreateAssociatedTokenAccount(conn, payer, mint, kp.publicKey)).address;
  await mintTo(conn, payer, mint, ata, payer, tokens);
  return { kp, ata };
}

const equbPda = (organizer: PublicKey, id: BN) =>
  PublicKey.findProgramAddressSync([Buffer.from("equb"), organizer.toBuffer(), id.toArrayLike(Buffer, "le", 8)], program.programId)[0];
const vaultPda = (equb: PublicKey) =>
  PublicKey.findProgramAddressSync([Buffer.from("vault"), equb.toBuffer()], program.programId)[0];

async function balance(ata: PublicKey) {
  return (await getAccount(conn, ata)).amount;
}

/** Assert that a promise rejects with a given Anchor error code name. */
async function expectError(p: Promise<unknown>, code: string) {
  try {
    await p;
  } catch (e) {
    const msg = String((e as Error).message ?? e) + JSON.stringify((e as { logs?: string[] }).logs ?? []);
    expect(msg).toContain(code);
    return;
  }
  throw new Error(`Expected failure ${code}, but transaction succeeded`);
}

async function createEqub(organizer: Member, maxMembers: number, opts: { period?: number; grace?: number; joinOrganizer?: boolean } = {}) {
  const id = new BN(Math.floor(Math.random() * 1e12));
  const equb = equbPda(organizer.kp.publicKey, id);
  const vault = vaultPda(equb);
  const ixs = [
    await program.methods
      .initializeEqub(id, new BN(AMOUNT.toString()), maxMembers, new BN(opts.period ?? 7 * 86_400), new BN(opts.grace ?? 0))
      .accountsPartial({ organizer: organizer.kp.publicKey, equb, mint, vault, tokenProgram: TOKEN_PROGRAM_ID, systemProgram: SystemProgram.programId })
      .instruction(),
  ];
  if (opts.joinOrganizer !== false) {
    ixs.push(await program.methods.joinEqub().accountsPartial({ member: organizer.kp.publicKey, equb }).instruction());
  }
  await provider.sendAndConfirm(new Transaction().add(...ixs), [organizer.kp]);
  return { id, equb, vault };
}

const join = (equb: PublicKey, m: Member) =>
  program.methods.joinEqub().accountsPartial({ member: m.kp.publicKey, equb }).signers([m.kp]).rpc();

const contribute = (equb: PublicKey, vault: PublicKey, m: Member, round: number, overrides: Partial<{ memberToken: PublicKey; vault: PublicKey; mint: PublicKey }> = {}) =>
  program.methods
    .contribute(round)
    .accountsPartial({
      member: m.kp.publicKey,
      equb,
      mint: overrides.mint ?? mint,
      memberToken: overrides.memberToken ?? m.ata,
      vault: overrides.vault ?? vault,
      tokenProgram: TOKEN_PROGRAM_ID,
    })
    .signers([m.kp])
    .rpc();

const release = (equb: PublicKey, vault: PublicKey, caller: Member, round: number, recipientToken: PublicKey) =>
  program.methods
    .releasePayout(round)
    .accountsPartial({ caller: caller.kp.publicKey, equb, mint, vault, recipientToken, tokenProgram: TOKEN_PROGRAM_ID })
    .signers([caller.kp])
    .rpc();

beforeAll(async () => {
  // A program loaded at validator start becomes executable a slot later; wait until it is.
  for (let i = 0; i < 60; i++) {
    const info = await conn.getAccountInfo(program.programId);
    const slot = await conn.getSlot();
    if (info?.executable && slot > 2) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  await new Promise((r) => setTimeout(r, 1500));
  mint = await createMint(conn, payer, payer.publicKey, null, DECIMALS);
  fakeMint = await createMint(conn, payer, payer.publicKey, null, DECIMALS);
});

describe("lifecycle: create, join, order, start", () => {
  let org: Member, a: Member, b: Member, c: Member, outsider: Member;
  let e: Awaited<ReturnType<typeof createEqub>>;

  beforeAll(async () => {
    [org, a, b, c, outsider] = await Promise.all([newMember(), newMember(), newMember(), newMember(), newMember()]);
    e = await createEqub(org, 4);
  });

  it("initializes with a PDA-owned vault and the organizer as member #1", async () => {
    const acct = await program.account.equb.fetch(e.equb);
    expect(acct.organizer.toBase58()).toBe(org.kp.publicKey.toBase58());
    expect(acct.contributionAmount.toString()).toBe(AMOUNT.toString());
    expect(acct.maxMembers).toBe(4);
    expect(acct.members.map(String)).toEqual([org.kp.publicKey.toBase58()]);
    const vault = await getAccount(conn, e.vault);
    expect(vault.owner.toBase58()).toBe(e.equb.toBase58()); // only the program can sign for it
    expect(vault.mint.toBase58()).toBe(mint.toBase58());
  });

  it("rejects invalid parameters", async () => {
    const id = new BN(1);
    const equb = equbPda(org.kp.publicKey, id);
    await expectError(
      program.methods.initializeEqub(id, new BN(0), 4, new BN(86_400), new BN(0))
        .accountsPartial({ organizer: org.kp.publicKey, equb, mint, vault: vaultPda(equb) }).signers([org.kp]).rpc(),
      "InvalidAmount",
    );
    await expectError(
      program.methods.initializeEqub(id, new BN(1), 1, new BN(86_400), new BN(0))
        .accountsPartial({ organizer: org.kp.publicKey, equb, mint, vault: vaultPda(equb) }).signers([org.kp]).rpc(),
      "InvalidMemberCount",
    );
  });

  it("registers members and prevents duplicate membership", async () => {
    await join(e.equb, a);
    await expectError(join(e.equb, a), "AlreadyMember");
    await join(e.equb, b);
  });

  it("cannot start before the group is full", async () => {
    await expectError(program.methods.startEqub().accountsPartial({ organizer: org.kp.publicKey, equb: e.equb }).signers([org.kp]).rpc(), "NotFull");
  });

  it("rejects joining a full group", async () => {
    await join(e.equb, c);
    await expectError(join(e.equb, outsider), "EqubFull");
  });

  it("only the organizer can set payout order, and only as a permutation", async () => {
    const order = [c, a, org, b].map((m) => m.kp.publicKey);
    await expectError(
      program.methods.setPayoutOrder(order).accountsPartial({ organizer: a.kp.publicKey, equb: e.equb }).signers([a.kp]).rpc(),
      "Unauthorized",
    );
    await expectError(
      program.methods.setPayoutOrder([c, a, a, b].map((m) => m.kp.publicKey)).accountsPartial({ organizer: org.kp.publicKey, equb: e.equb }).signers([org.kp]).rpc(),
      "InvalidPayoutOrder",
    );
    await expectError(
      program.methods.setPayoutOrder([c, a, outsider, b].map((m) => m.kp.publicKey)).accountsPartial({ organizer: org.kp.publicKey, equb: e.equb }).signers([org.kp]).rpc(),
      "InvalidPayoutOrder",
    );
    await program.methods.setPayoutOrder(order).accountsPartial({ organizer: org.kp.publicKey, equb: e.equb }).signers([org.kp]).rpc();
    const acct = await program.account.equb.fetch(e.equb);
    expect(acct.members.map(String)).toEqual(order.map(String));
  });

  it("only the organizer can start; rules freeze after start", async () => {
    await expectError(program.methods.startEqub().accountsPartial({ organizer: a.kp.publicKey, equb: e.equb }).signers([a.kp]).rpc(), "Unauthorized");
    await program.methods.startEqub().accountsPartial({ organizer: org.kp.publicKey, equb: e.equb }).signers([org.kp]).rpc();
    const acct = await program.account.equb.fetch(e.equb);
    expect(acct.status).toEqual({ active: {} });
    await expectError(
      program.methods.setPayoutOrder([a, c, org, b].map((m) => m.kp.publicKey)).accountsPartial({ organizer: org.kp.publicKey, equb: e.equb }).signers([org.kp]).rpc(),
      "NotOpen",
    );
    await expectError(join(e.equb, outsider), "NotOpen");
    await expectError(program.methods.startEqub().accountsPartial({ organizer: org.kp.publicKey, equb: e.equb }).signers([org.kp]).rpc(), "NotOpen");
  });
});

describe("contributions, escrow and payouts", () => {
  let org: Member, a: Member, b: Member, outsider: Member;
  let e: Awaited<ReturnType<typeof createEqub>>;
  let order: Member[];

  beforeAll(async () => {
    [org, a, b, outsider] = await Promise.all([newMember(), newMember(), newMember(), newMember()]);
    e = await createEqub(org, 3);
    await join(e.equb, a);
    await join(e.equb, b);
    await program.methods.startEqub().accountsPartial({ organizer: org.kp.publicKey, equb: e.equb }).signers([org.kp]).rpc();
    order = [org, a, b];
  });

  it("rejects contributions from non-members", async () => {
    await expectError(contribute(e.equb, e.vault, outsider, 0), "NotMember");
  });

  it("rejects contributions for the wrong round", async () => {
    await expectError(contribute(e.equb, e.vault, a, 1), "WrongRound");
  });

  it("rejects a token account of the wrong mint", async () => {
    const wrong = (await getOrCreateAssociatedTokenAccount(conn, payer, fakeMint, a.kp.publicKey)).address;
    await mintTo(conn, payer, fakeMint, wrong, payer, 1_000_000_000n);
    await expectError(contribute(e.equb, e.vault, a, 0, { memberToken: wrong, mint: fakeMint }), "WrongMint");
    await expectError(contribute(e.equb, e.vault, a, 0, { memberToken: wrong }), "ConstraintTokenMint");
  });

  it("rejects vault substitution", async () => {
    const attackerVault = await createAccount(conn, payer, mint, outsider.kp.publicKey, Keypair.generate());
    await expectError(contribute(e.equb, e.vault, a, 0, { vault: attackerVault }), "WrongVault");
  });

  it("moves exactly the configured amount into escrow and prevents double contribution", async () => {
    const before = await balance(a.ata);
    await contribute(e.equb, e.vault, a, 0);
    expect(before - (await balance(a.ata))).toBe(AMOUNT);
    expect(await balance(e.vault)).toBe(AMOUNT);
    await expectError(contribute(e.equb, e.vault, a, 0), "AlreadyContributed");
  });

  it("blocks payout before every member has contributed", async () => {
    await expectError(release(e.equb, e.vault, a, 0, org.ata), "RoundIncomplete");
  });

  it("blocks payout to anyone but the scheduled recipient, and by non-members", async () => {
    await contribute(e.equb, e.vault, org, 0);
    await contribute(e.equb, e.vault, b, 0);
    expect(await balance(e.vault)).toBe(AMOUNT * 3n);
    await expectError(release(e.equb, e.vault, a, 0, a.ata), "WrongRecipient"); // a tries to redirect pot to self
    await expectError(release(e.equb, e.vault, outsider, 0, org.ata), "NotMember");
  });

  it("any member can release the full pot to the scheduled recipient, exactly once", async () => {
    const before = await balance(org.ata);
    await release(e.equb, e.vault, b, 0, org.ata); // triggered by b, paid to org (position 1)
    expect((await balance(org.ata)) - before).toBe(AMOUNT * 3n);
    expect(await balance(e.vault)).toBe(0n);
    const acct = await program.account.equb.fetch(e.equb);
    expect(acct.currentRound).toBe(1);
    expect(acct.roundsPaid).toBe(1);
    expect(acct.contributedMask).toBe(0);
    await expectError(release(e.equb, e.vault, b, 0, org.ata), "WrongRound"); // replay
  });

  it("runs every round to completion; each member is paid exactly once", async () => {
    const start = await Promise.all(order.map((m) => balance(m.ata)));
    for (let r = 1; r < 3; r++) {
      for (const m of order) await contribute(e.equb, e.vault, m, r);
      await release(e.equb, e.vault, org, r, order[r].ata);
    }
    const acct = await program.account.equb.fetch(e.equb);
    expect(acct.status).toEqual({ completed: {} });
    expect(acct.roundsPaid).toBe(3);
    const end = await Promise.all(order.map((m) => balance(m.ata)));
    // org already received in round 0; in rounds 1..2 it pays 2x and receives 0.
    expect(start[0] - end[0]).toBe(AMOUNT * 2n);
    // a and b each paid 2x and received 3x in these rounds.
    expect(end[1] - start[1]).toBe(AMOUNT);
    expect(end[2] - start[2]).toBe(AMOUNT);
    await expectError(contribute(e.equb, e.vault, a, 2), "NotActive");
  });
});

describe("stalled round refunds", () => {
  it("refunds only after deadline+grace, only to contributors, once, and blocks payout afterwards", async () => {
    const [org, a, b] = await Promise.all([newMember(), newMember(), newMember()]);
    const e = await createEqub(org, 3, { period: 60, grace: 0 });
    await join(e.equb, a);
    await join(e.equb, b);
    await program.methods.startEqub().accountsPartial({ organizer: org.kp.publicKey, equb: e.equb }).signers([org.kp]).rpc();
    await contribute(e.equb, e.vault, org, 0);
    await contribute(e.equb, e.vault, a, 0);
    // b never pays: round stalls.

    const claim = (m: Member) =>
      program.methods.claimRefund(0)
        .accountsPartial({ member: m.kp.publicKey, equb: e.equb, mint, vault: e.vault, memberToken: m.ata, tokenProgram: TOKEN_PROGRAM_ID })
        .signers([m.kp]).rpc();

    await expectError(claim(a), "RefundNotAvailable");
    await new Promise((r) => setTimeout(r, 63_000)); // wait past the 60s deadline (validator clock)

    const before = await balance(a.ata);
    await claim(a);
    expect((await balance(a.ata)) - before).toBe(AMOUNT);
    const acct = await program.account.equb.fetch(e.equb);
    expect(acct.status).toEqual({ cancelled: {} });
    await expectError(claim(a), "AlreadyRefunded");
    await expectError(claim(b), "NothingToRefund");
    await expectError(contribute(e.equb, e.vault, b, 0), "NotActive");
    await expectError(release(e.equb, e.vault, a, 0, org.ata), "NotActive");
    await claim(org);
    expect(await balance(e.vault)).toBe(0n);
  }, 120_000);
});
