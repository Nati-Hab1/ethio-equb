/**
 * ETB Equb lifecycle against a real (PGlite) Postgres with production migrations.
 * Chapa HTTP is mocked here; these tests prove OUR logic (validation,
 * idempotency, authorization, round progression), not Chapa's API.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, createUser } from "../helpers/db";
import * as schema from "@/lib/db/schema";
import { createEqubSchema } from "@/lib/validation/schemas";

const chapaMock = vi.hoisted(() => ({
  verify: vi.fn(),
  initialize: vi.fn(async () => "https://checkout.chapa.co/checkout/payment/test-session"),
}));
vi.mock("@/lib/payments/chapa/client", () => ({
  chapaVerify: chapaMock.verify,
  chapaInitialize: chapaMock.initialize,
  chapaConfigured: () => true,
  chapaTestMode: () => true,
}));

const svc = await import("@/lib/equb/service");
const chapa = await import("@/lib/payments/chapa/service");
const { getEqubDetail, getDashboard } = await import("@/lib/equb/queries");
const { getEqubAccess } = await import("@/lib/auth/authorization");

type Db = Awaited<ReturnType<typeof createTestDb>>;
let db: Db;

const input = (over: Partial<Record<string, unknown>> = {}) =>
  createEqubSchema.parse({
    name: "Merkato Traders Equb",
    description: "Monthly savings among shop owners",
    paymentModel: "chapa_etb",
    contributionAmount: "1000",
    frequency: "monthly",
    maxMembers: 3,
    graceDays: 2,
    startDate: "2026-12-01",
    ...over,
  });

async function setupFullEqub() {
  const organizer = await createUser(db, "Abebe Kebede");
  const m2 = await createUser(db, "Tigist Alemu");
  const m3 = await createUser(db, "Dawit Haile");
  const equb = await svc.createEqub(organizer, input());
  await svc.joinEtbEqub(m2, equb.inviteCode);
  await svc.joinEtbEqub(m3, equb.inviteCode);
  return { organizer, m2, m3, equb };
}

function chapaSuccess(txRef: string, amount: number | string = 1000) {
  return { status: "success", amount, currency: "ETB", tx_ref: txRef, reference: "APtest123", payment_method: "telebirr" };
}

beforeEach(async () => {
  db = await createTestDb();
  chapaMock.verify.mockReset();
});

describe("create & join", () => {
  it("creates an ETB Equb with the organizer as member #1 and an invite code", async () => {
    const organizer = await createUser(db);
    const equb = await svc.createEqub(organizer, input());
    expect(equb.status).toBe("open");
    expect(equb.contributionAmount).toBe(100_000n);
    expect(equb.inviteCode).toMatch(/^[A-Z0-9]{8}$/);
    const members = await db.select().from(schema.equbMembers).where(eq(schema.equbMembers.equbId, equb.id));
    expect(members).toHaveLength(1);
    expect(members[0].payoutPosition).toBe(1);
  });

  it("rejects duplicate membership", async () => {
    const { m2, equb } = await setupFullEqub();
    await expect(svc.joinEtbEqub(m2, equb.inviteCode)).rejects.toThrow(/already a member/);
  });

  it("rejects joining a full group", async () => {
    const { equb } = await setupFullEqub();
    const late = await createUser(db, "Late Joiner");
    await expect(svc.joinEtbEqub(late, equb.inviteCode)).rejects.toThrow(/full/);
  });

  it("rejects an unknown invite code", async () => {
    const u = await createUser(db);
    await expect(svc.joinEtbEqub(u, "ZZZZZZZZ")).rejects.toThrow(/No Equb/);
  });

  it("database rejects mixed currency/payment model", async () => {
    const u = await createUser(db);
    await expect(
      db.insert(schema.equbs).values({
        organizerId: u.id,
        name: "bad",
        contributionAmount: 1n,
        currency: "EQUSD",
        paymentModel: "chapa_etb",
        frequency: "weekly",
        maxMembers: 2,
        startDate: new Date(),
        status: "open",
        inviteCode: "BADBAD22",
      }),
    ).rejects.toThrow();
  });
});

describe("authorization (per-Equb roles, IDOR)", () => {
  it("non-members get NOT_FOUND for an Equb id", async () => {
    const { equb } = await setupFullEqub();
    const stranger = await createUser(db, "Stranger");
    await expect(getEqubAccess(equb.id, stranger)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(getEqubDetail(equb.id, stranger)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("only the organizer can start or reorder", async () => {
    const { m2, equb } = await setupFullEqub();
    await expect(svc.startEtbEqub(m2, equb.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
    const ids = (await svc.listMemberIdsInOrder(equb.id)).map((r) => r.id);
    await expect(svc.setEtbPayoutOrder(m2, equb.id, ids.reverse())).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("a member cannot pay someone else's contribution", async () => {
    const { organizer, m2, equb } = await setupFullEqub();
    await svc.startEtbEqub(organizer, equb.id);
    const all = await db.query.contributions.findMany({
      where: eq(schema.contributions.equbId, equb.id),
      with: { member: true },
    });
    const organizersContribution = all.find((c) => c.member.userId === organizer.id)!;
    await expect(chapa.initializeContributionPayment(m2, organizersContribution.id)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });
});

describe("payout order and start", () => {
  it("organizer can permute payout order before start; invalid permutations rejected", async () => {
    const { organizer, equb } = await setupFullEqub();
    const ids = (await svc.listMemberIdsInOrder(equb.id)).map((r) => r.id);
    await svc.setEtbPayoutOrder(organizer, equb.id, [ids[2], ids[0], ids[1]]);
    const after = (await svc.listMemberIdsInOrder(equb.id)).map((r) => r.id);
    expect(after).toEqual([ids[2], ids[0], ids[1]]);
    await expect(svc.setEtbPayoutOrder(organizer, equb.id, [ids[0], ids[0], ids[1]])).rejects.toThrow(/exactly once/);
  });

  it("cannot start before the group is full", async () => {
    const organizer = await createUser(db);
    const equb = await svc.createEqub(organizer, input());
    await expect(svc.startEtbEqub(organizer, equb.id)).rejects.toThrow(/Waiting for members/);
  });

  it("start generates N rounds and N×N obligations, then locks order and joining", async () => {
    const { organizer, equb } = await setupFullEqub();
    await svc.startEtbEqub(organizer, equb.id);
    const rounds = await db.select().from(schema.rounds).where(eq(schema.rounds.equbId, equb.id));
    const contribs = await db.select().from(schema.contributions).where(eq(schema.contributions.equbId, equb.id));
    expect(rounds).toHaveLength(3);
    expect(contribs).toHaveLength(9);
    expect(rounds.every((r) => r.expectedAmount === 300_000n)).toBe(true);
    await expect(svc.startEtbEqub(organizer, equb.id)).rejects.toThrow(/already started/);
    const ids = (await svc.listMemberIdsInOrder(equb.id)).map((r) => r.id);
    await expect(svc.setEtbPayoutOrder(organizer, equb.id, ids.reverse())).rejects.toThrow(/locked/);
  });
});

describe("Chapa settlement + round progression", () => {
  async function startedEqub() {
    const ctx = await setupFullEqub();
    await svc.startEtbEqub(ctx.organizer, ctx.equb.id);
    const round1 = await db.query.rounds.findFirst({
      where: and(eq(schema.rounds.equbId, ctx.equb.id), eq(schema.rounds.roundNumber, 1)),
      with: { contributions: { with: { member: true } } },
    });
    return { ...ctx, round1: round1! };
  }

  async function payViaChapa(userId: string, contributionId: string, verifyPayload?: (ref: string) => unknown) {
    const user = (await db.query.users.findFirst({ where: eq(schema.users.id, userId) }))!;
    const { txRef } = await chapa.initializeContributionPayment(user, contributionId);
    chapaMock.verify.mockImplementation(async (ref: string) => (verifyPayload ? verifyPayload(ref) : chapaSuccess(ref)));
    return { txRef, result: await chapa.verifyAndSettlePayment(txRef) };
  }

  it("does not settle when Chapa reports pending / not found", async () => {
    const { round1 } = await startedEqub();
    const c = round1.contributions[0];
    const { result } = await payViaChapa(c.member.userId, c.id, () => null);
    expect(result.status).toBe("pending");
    const after = await db.query.contributions.findFirst({ where: eq(schema.contributions.id, c.id) });
    expect(after!.status).toBe("unpaid");
  });

  it("rejects amount mismatch and wrong currency", async () => {
    const { round1 } = await startedEqub();
    const c = round1.contributions[0];
    const { result } = await payViaChapa(c.member.userId, c.id, (ref) => chapaSuccess(ref, "999.99"));
    expect(result.status).toBe("failed");
    const c2 = round1.contributions[1];
    const r2 = await payViaChapa(c2.member.userId, c2.id, (ref) => ({ ...chapaSuccess(ref), currency: "USD" }));
    expect(r2.result.status).toBe("failed");
  });

  it("settles a verified payment exactly once (idempotent webhook/callback)", async () => {
    const { round1 } = await startedEqub();
    const c = round1.contributions[0];
    const { txRef, result } = await payViaChapa(c.member.userId, c.id);
    expect(result.status).toBe("success");
    // Webhook retries + callback + return page all re-run verification:
    expect((await chapa.verifyAndSettlePayment(txRef)).status).toBe("success");
    expect((await chapa.verifyAndSettlePayment(txRef)).status).toBe("success");
    const r = await db.query.rounds.findFirst({ where: eq(schema.rounds.id, round1.id) });
    expect(r!.confirmedAmount).toBe(100_000n); // counted once
  });

  it("refuses a new checkout for an already-paid contribution", async () => {
    const { round1 } = await startedEqub();
    const c = round1.contributions[0];
    await payViaChapa(c.member.userId, c.id);
    const user = (await db.query.users.findFirst({ where: eq(schema.users.id, c.member.userId) }))!;
    await expect(chapa.initializeContributionPayment(user, c.id)).rejects.toThrow(/already paid/);
  });

  it("marks a second successful payment for the same obligation as duplicate", async () => {
    const { round1 } = await startedEqub();
    const c = round1.contributions[0];
    const user = (await db.query.users.findFirst({ where: eq(schema.users.id, c.member.userId) }))!;
    chapaMock.verify.mockResolvedValue(null);
    const a = await chapa.initializeContributionPayment(user, c.id);
    const b = await chapa.initializeContributionPayment(user, c.id); // user opened two tabs
    chapaMock.verify.mockImplementation(async (ref: string) => chapaSuccess(ref));
    expect((await chapa.verifyAndSettlePayment(a.txRef)).status).toBe("success");
    expect((await chapa.verifyAndSettlePayment(b.txRef)).status).toBe("duplicate");
    const r = await db.query.rounds.findFirst({ where: eq(schema.rounds.id, round1.id) });
    expect(r!.confirmedAmount).toBe(100_000n);
  });

  it("blocks premature payout, then pays out and advances after all contributions", async () => {
    const { organizer, equb, round1 } = await startedEqub();
    await expect(svc.recordManualEtbPayout(organizer, equb.id, 1, "TB-REF-1")).rejects.toThrow(/every contribution/);

    for (const c of round1.contributions) await payViaChapa(c.member.userId, c.id);
    const ready = await db.query.rounds.findFirst({ where: eq(schema.rounds.id, round1.id) });
    expect(ready!.status).toBe("payout_ready");

    await svc.recordManualEtbPayout(organizer, equb.id, 1, "TB-REF-1");
    await expect(svc.recordManualEtbPayout(organizer, equb.id, 1, "TB-REF-1")).rejects.toThrow();
    const e = await db.query.equbs.findFirst({ where: eq(schema.equbs.id, equb.id) });
    expect(e!.currentRound).toBe(2);
    const p = await db.select().from(schema.payouts).where(eq(schema.payouts.equbId, equb.id));
    expect(p).toHaveLength(1);
    expect(p[0].method).toBe("manual_etb");
  });

  it("cannot pay a future round's contribution", async () => {
    const { equb } = await startedEqub();
    const round2 = await db.query.rounds.findFirst({
      where: and(eq(schema.rounds.equbId, equb.id), eq(schema.rounds.roundNumber, 2)),
      with: { contributions: { with: { member: true } } },
    });
    const c = round2!.contributions[0];
    const user = (await db.query.users.findFirst({ where: eq(schema.users.id, c.member.userId) }))!;
    await expect(chapa.initializeContributionPayment(user, c.id)).rejects.toThrow(/current round/);
  });

  it("runs a full Equb to completion; every member paid exactly once", async () => {
    const { organizer, equb } = await startedEqub();
    for (let n = 1; n <= 3; n++) {
      const round = await db.query.rounds.findFirst({
        where: and(eq(schema.rounds.equbId, equb.id), eq(schema.rounds.roundNumber, n)),
        with: { contributions: { with: { member: true } } },
      });
      for (const c of round!.contributions) await payViaChapa(c.member.userId, c.id);
      await svc.recordManualEtbPayout(organizer, equb.id, n, `REF-${n}`);
    }
    const e = await db.query.equbs.findFirst({ where: eq(schema.equbs.id, equb.id) });
    expect(e!.status).toBe("completed");
    const payouts = await db.select().from(schema.payouts).where(eq(schema.payouts.equbId, equb.id));
    expect(new Set(payouts.map((p) => p.recipientMemberId)).size).toBe(3);
    const dash = await getDashboard(organizer);
    expect(dash.completedCount).toBe(1);
    expect(dash.totals.ETB).toBe(300_000n); // organizer paid 3 x 1,000 ETB
    expect(dash.totals.EQUSD).toBe(0n); // currencies never mixed
  });
});
