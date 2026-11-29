/**
 * Equb round engine + authorization against a real (PGlite) Postgres with the
 * production migrations.
 *
 * In production these service functions are called by the chain sync
 * (src/lib/solana/sync.ts) after it has verified on-chain transactions. Here
 * they are called directly so the engine's invariants (rounds, settlement,
 * payout, completion, idempotency) are tested without a validator. The
 * end-to-end chain path is covered by tests/solana/sync.test.ts.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { and, asc, eq } from "drizzle-orm";
import { createTestDb, createUser } from "../helpers/db";
import * as schema from "@/lib/db/schema";
import { createEqubSchema } from "@/lib/validation/schemas";

process.env.NEXT_PUBLIC_EQUB_TOKEN_MINT = "8aXjKCRRZfvjnXccGreLddyhZaG3e6Tu6QEgJgSADSiY";

const svc = await import("@/lib/equb/service");
const { getDb } = await import("@/lib/db/client");
const { getEqubDetail, getDashboard } = await import("@/lib/equb/queries");
const { getEqubAccess } = await import("@/lib/auth/authorization");

type Db = Awaited<ReturnType<typeof createTestDb>>;
let db: Db;

const input = (over: Partial<Record<string, unknown>> = {}) =>
  createEqubSchema.parse({
    name: "Bole Friends Equb",
    description: "Weekly savings among friends",
    contributionAmount: "25",
    frequency: "weekly",
    maxMembers: 3,
    graceDays: 1,
    startDate: "2026-12-01",
    ...over,
  });

const WALLET = "CiRDZPE6cXSPeruYXd4GjM18dWNv9m16xHF4EDM9LedD";

/** Organizer + 2 members seated in order, mirroring what chain sync writes after join txs. */
async function setupOpenEqub() {
  const organizer = await createUser(db, "Abebe Kebede");
  const m2 = await createUser(db, "Tigist Alemu");
  const m3 = await createUser(db, "Dawit Haile");
  const equb = await svc.createEqub(organizer, input(), WALLET);
  await db.update(schema.equbs).set({ status: "open" }).where(eq(schema.equbs.id, equb.id));
  for (const [i, u] of [organizer, m2, m3].entries()) {
    await db.insert(schema.equbMembers).values({ equbId: equb.id, userId: u.id, payoutPosition: i + 1, walletAddress: `wallet-${i + 1}` });
  }
  return { organizer, m2, m3, equb };
}

async function start(equbId: string) {
  await getDb().transaction(async (tx) => {
    const [e] = await tx.select().from(schema.equbs).where(eq(schema.equbs.id, equbId));
    const members = await tx.select().from(schema.equbMembers).where(eq(schema.equbMembers.equbId, equbId)).orderBy(asc(schema.equbMembers.payoutPosition));
    await svc.activateEqubRounds(tx, e, members, new Date("2026-12-01T09:00:00Z"));
  });
}

async function roundOf(equbId: string, n: number) {
  return (await db.query.rounds.findFirst({
    where: and(eq(schema.rounds.equbId, equbId), eq(schema.rounds.roundNumber, n)),
    with: { contributions: true },
  }))!;
}

const settle = (contributionId: string) => getDb().transaction((tx) => svc.settleContribution(tx, contributionId, new Date()));

async function payout(equbId: string, n: number, sig = `sig-${equbId.slice(0, 6)}-${n}`) {
  await getDb().transaction(async (tx) => {
    const [e] = await tx.select().from(schema.equbs).where(eq(schema.equbs.id, equbId));
    const r = await tx.query.rounds.findFirst({ where: and(eq(schema.rounds.equbId, equbId), eq(schema.rounds.roundNumber, n)) });
    await svc.recordPayoutAndAdvance(tx, e, r!, { solanaSignature: sig, at: new Date() });
  });
}

beforeEach(async () => {
  db = await createTestDb();
});

describe("create", () => {
  it("creates a Solana Equb awaiting on-chain setup, with seed, mint and invite code", async () => {
    const organizer = await createUser(db);
    const equb = await svc.createEqub(organizer, input(), WALLET);
    expect(equb.status).toBe("pending_chain");
    expect(equb.paymentModel).toBe("solana_spl");
    expect(equb.currency).toBe("EQUSD");
    expect(equb.contributionAmount).toBe(25_000_000n);
    expect(equb.solanaEqubSeed).not.toBeNull();
    expect(equb.solanaMint).toBe(process.env.NEXT_PUBLIC_EQUB_TOKEN_MINT);
    expect(equb.inviteCode).toMatch(/^[A-Z0-9]{8}$/);
    // Membership is created by chain sync, never by the app.
    expect(await db.$count(schema.equbMembers, eq(schema.equbMembers.equbId, equb.id))).toBe(0);
  });

  it("requires a verified organizer wallet", async () => {
    const organizer = await createUser(db);
    await expect(svc.createEqub(organizer, input())).rejects.toThrow(/Verify a Solana wallet/);
  });

  it("database rejects non-Solana Equbs and Equbs without seed/mint", async () => {
    const u = await createUser(db);
    await expect(
      db.insert(schema.equbs).values({
        organizerId: u.id,
        name: "no seed",
        contributionAmount: 1n,
        currency: "EQUSD",
        paymentModel: "solana_spl",
        frequency: "weekly",
        maxMembers: 2,
        startDate: new Date(),
        status: "open",
        inviteCode: "BADBAD22",
      }),
    ).rejects.toThrow();
  });

  it("database rejects duplicate membership", async () => {
    const { m2, equb } = await setupOpenEqub();
    await expect(db.insert(schema.equbMembers).values({ equbId: equb.id, userId: m2.id, payoutPosition: 9 })).rejects.toThrow();
  });
});

describe("authorization (per-Equb roles, IDOR)", () => {
  it("non-members get NOT_FOUND for an Equb id", async () => {
    const { equb } = await setupOpenEqub();
    const stranger = await createUser(db, "Stranger");
    await expect(getEqubAccess(equb.id, stranger)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(getEqubDetail(equb.id, stranger)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("members and organizer get the right roles", async () => {
    const { organizer, m2, equb } = await setupOpenEqub();
    expect(await getEqubAccess(equb.id, organizer)).toMatchObject({ isOrganizer: true, isMember: true });
    expect(await getEqubAccess(equb.id, m2)).toMatchObject({ isOrganizer: false, isMember: true });
  });

  it("invite preview finds the Equb only by its exact code", async () => {
    const { equb } = await setupOpenEqub();
    expect((await svc.getInvitePreview(equb.inviteCode))?.id).toBe(equb.id);
    expect(await svc.getInvitePreview("ZZZZZZZZ")).toBeNull();
  });
});

describe("round engine (called by chain sync)", () => {
  it("start generates N rounds and N×N obligations with the full pot per round", async () => {
    const { equb } = await setupOpenEqub();
    await start(equb.id);
    const rounds = await db.select().from(schema.rounds).where(eq(schema.rounds.equbId, equb.id));
    expect(rounds).toHaveLength(3);
    expect(await db.$count(schema.contributions, eq(schema.contributions.equbId, equb.id))).toBe(9);
    expect(rounds.every((r) => r.expectedAmount === 75_000_000n)).toBe(true);
    const e = await db.query.equbs.findFirst({ where: eq(schema.equbs.id, equb.id) });
    expect(e).toMatchObject({ status: "active", currentRound: 1 });
  });

  it("settles each contribution once (idempotent re-sync)", async () => {
    const { equb } = await setupOpenEqub();
    await start(equb.id);
    const r1 = await roundOf(equb.id, 1);
    expect(await settle(r1.contributions[0].id)).toBe(true);
    expect(await settle(r1.contributions[0].id)).toBe(false);
    expect((await roundOf(equb.id, 1)).confirmedAmount).toBe(25_000_000n);
  });

  it("refuses to settle a future round's contribution", async () => {
    const { equb } = await setupOpenEqub();
    await start(equb.id);
    const r2 = await roundOf(equb.id, 2);
    await expect(settle(r2.contributions[0].id)).rejects.toThrow(/not for the current round/);
  });

  it("blocks premature payout, then pays out once and advances", async () => {
    const { equb } = await setupOpenEqub();
    await start(equb.id);
    const r1 = await roundOf(equb.id, 1);
    await settle(r1.contributions[0].id);
    await expect(payout(equb.id, 1)).rejects.toThrow(/every contribution/);
    for (const c of r1.contributions.slice(1)) await settle(c.id);
    expect((await roundOf(equb.id, 1)).status).toBe("payout_ready");
    await payout(equb.id, 1, "sig-round-1");
    await expect(payout(equb.id, 1, "sig-round-1-again")).rejects.toThrow();
    const e = await db.query.equbs.findFirst({ where: eq(schema.equbs.id, equb.id) });
    expect(e!.currentRound).toBe(2);
    expect((await roundOf(equb.id, 2)).status).toBe("collecting");
    const p = await db.select().from(schema.payouts).where(eq(schema.payouts.equbId, equb.id));
    expect(p).toHaveLength(1);
    expect(p[0]).toMatchObject({ method: "solana_program", solanaSignature: "sig-round-1" });
  });

  it("runs a full Equb to completion; every member paid exactly once", async () => {
    const { organizer, equb } = await setupOpenEqub();
    await start(equb.id);
    for (let n = 1; n <= 3; n++) {
      for (const c of (await roundOf(equb.id, n)).contributions) await settle(c.id);
      await payout(equb.id, n);
    }
    const e = await db.query.equbs.findFirst({ where: eq(schema.equbs.id, equb.id) });
    expect(e!.status).toBe("completed");
    const payouts = await db.select().from(schema.payouts).where(eq(schema.payouts.equbId, equb.id));
    expect(new Set(payouts.map((p) => p.recipientMemberId)).size).toBe(3);
    const dash = await getDashboard(organizer);
    expect(dash.completedCount).toBe(1);
  });

  it("notifies members idempotently (no duplicate notifications on re-sync)", async () => {
    const { organizer, equb } = await setupOpenEqub();
    await start(equb.id);
    for (const c of (await roundOf(equb.id, 1)).contributions) await settle(c.id);
    const count = () => db.$count(schema.notifications, eq(schema.notifications.userId, organizer.id));
    const before = await count();
    for (const c of (await roundOf(equb.id, 1)).contributions) await settle(c.id); // re-sync
    expect(await count()).toBe(before);
  });
});
