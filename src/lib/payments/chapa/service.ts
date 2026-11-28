/**
 * ETB contribution payments through Chapa.
 *
 * Flow
 *   1. initializeContributionPayment(): validate membership / round / amount on
 *      the server, create a `payments` row (pending) with a unique tx_ref, call
 *      Chapa initialize, return checkout_url.
 *   2. User pays on Chapa's hosted checkout (telebirr, CBE Birr, cards, ...).
 *   3. Any of: callback_url GET, webhook POST, the return page, or a manual
 *      "check status" call -> verifyAndSettlePayment(tx_ref).
 *   4. verifyAndSettlePayment() re-queries Chapa and settles ONLY if
 *      status === "success" AND currency === ETB AND amount === expected AND
 *      tx_ref matches. Redirects/callback params are never trusted.
 *
 * Idempotency: the status flip pending->success is a conditional UPDATE, and a
 * partial unique index allows one successful payment per contribution. A second
 * verified payment for an already-paid contribution is stored as `duplicate`
 * (requires manual refund) instead of double-counting.
 */
import "server-only";
import { randomUUID } from "node:crypto";
import { and, desc, eq, ne } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { contributions, payments, type User } from "@/lib/db/schema";
import { AppError } from "@/lib/errors";
import { formatMoney, parseAmount, toDecimalString } from "@/lib/equb/money";
import { settleContribution, getContributionForCheckout } from "@/lib/equb/service";
import { audit, notify } from "@/lib/notifications/service";
import { chapaInitialize, chapaVerify, type ChapaVerifyData } from "./client";

export function appBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

/** tx_ref: "eq-" + uuid (unique, unguessable, matches txRefSchema). */
export function newTxRef(): string {
  return `eq-${randomUUID()}`;
}

export async function initializeContributionPayment(user: User, contributionId: string) {
  const c = await getContributionForCheckout(user, contributionId);
  if (c.equb.paymentModel !== "chapa_etb" || c.currency !== "ETB") {
    throw new AppError("VALIDATION", "This contribution is paid with a Solana wallet, not Chapa.");
  }
  if (c.equb.status !== "active") throw new AppError("CONFLICT", "This Equb is not active.");
  if (c.round.roundNumber !== c.equb.currentRound) {
    throw new AppError("CONFLICT", "You can only pay the current round's contribution.");
  }
  if (c.status === "paid") throw new AppError("CONFLICT", "This contribution is already paid.");

  const db = getDb();

  // Before opening a new checkout, settle any earlier pending attempt that
  // actually succeeded at Chapa (prevents paying twice after a lost redirect).
  const pending = await db.query.payments.findMany({
    where: and(eq(payments.contributionId, c.id), eq(payments.status, "pending")),
    orderBy: desc(payments.createdAt),
  });
  for (const p of pending) {
    const result = await verifyAndSettlePayment(p.txRef);
    if (result.status === "success") {
      throw new AppError("CONFLICT", "Your earlier payment was confirmed. This contribution is now paid.");
    }
  }

  const txRef = newTxRef();
  const [first, ...rest] = user.fullName.split(" ");
  const base = appBaseUrl();
  await db.insert(payments).values({
    contributionId: c.id,
    userId: user.id,
    provider: "chapa",
    amount: c.amount, // amount comes from the DB obligation, never from the client
    currency: "ETB",
    txRef,
    status: "pending",
  });

  const checkoutUrl = await chapaInitialize({
    amount: toDecimalString(c.amount, "ETB"),
    currency: "ETB",
    email: user.email || undefined,
    first_name: first || "Equb",
    last_name: rest.join(" ") || "Member",
    tx_ref: txRef,
    callback_url: `${base}/api/payments/chapa/callback`,
    return_url: `${base}/payments/result?tx_ref=${txRef}`,
    customization: { title: "Equb", description: `Round ${c.round.roundNumber} contribution` },
    meta: { equb_id: c.equbId, round: c.round.roundNumber },
  });

  await db.update(payments).set({ checkoutUrl }).where(eq(payments.txRef, txRef));
  await audit(db, {
    actorUserId: user.id,
    equbId: c.equbId,
    action: "payment.chapa.initialized",
    metadata: { txRef, round: c.round.roundNumber },
  });
  return { txRef, checkoutUrl };
}

export type SettleResult = { status: "success" | "pending" | "failed" | "duplicate" | "unknown"; txRef: string };

/** Pure check of Chapa's verify payload against what we expected. Exported for tests. */
export function evaluateChapaVerification(
  data: ChapaVerifyData | null,
  expected: { txRef: string; amount: bigint },
): { outcome: "success" | "pending" | "failed"; reason?: string } {
  if (!data) return { outcome: "pending", reason: "Chapa has no completed payment for this reference yet." };
  if (data.tx_ref !== expected.txRef) return { outcome: "failed", reason: "Reference mismatch" };
  const status = data.status.toLowerCase();
  if (status === "pending") return { outcome: "pending" };
  if (status !== "success") return { outcome: "failed", reason: `Chapa status: ${status}` };
  if (data.currency !== "ETB") return { outcome: "failed", reason: `Unexpected currency ${data.currency}` };
  let paid: bigint;
  try {
    paid = parseAmount(data.amount, "ETB");
  } catch {
    return { outcome: "failed", reason: "Unparseable amount" };
  }
  if (paid !== expected.amount) {
    return { outcome: "failed", reason: `Amount mismatch: paid ${toDecimalString(paid, "ETB")}` };
  }
  return { outcome: "success" };
}

/**
 * Verify a Chapa payment with Chapa's API and settle it. Safe to call any
 * number of times from any trigger (callback, webhook, return page, retry).
 */
export async function verifyAndSettlePayment(txRef: string): Promise<SettleResult> {
  const db = getDb();
  const payment = await db.query.payments.findFirst({ where: eq(payments.txRef, txRef) });
  if (!payment || payment.provider !== "chapa") return { status: "unknown", txRef };
  if (payment.status === "success" || payment.status === "duplicate") return { status: payment.status, txRef };

  const data = await chapaVerify(txRef);
  const verdict = evaluateChapaVerification(data, { txRef, amount: payment.amount });

  if (verdict.outcome === "pending") return { status: "pending", txRef };

  if (verdict.outcome === "failed") {
    await db
      .update(payments)
      .set({ status: "failed", failureReason: verdict.reason ?? null, verifiedAt: new Date() })
      .where(and(eq(payments.id, payment.id), eq(payments.status, "pending")));
    await notify(db, [payment.userId], {
      type: "payment_failed",
      title: "Payment not completed",
      message: `Your Chapa payment ${txRef.slice(0, 15)}… was not completed. You can retry from the Equb page.`,
      href: `/payments/result?tx_ref=${txRef}`,
      dedupeKey: `payfail:${payment.id}`,
    });
    return { status: "failed", txRef };
  }

  // outcome === success: settle atomically.
  return db.transaction(async (tx) => {
    // Serialise all settlement for this contribution behind a row lock.
    const [locked] = await tx
      .select({ status: contributions.status })
      .from(contributions)
      .where(eq(contributions.id, payment.contributionId))
      .for("update");
    const [current] = await tx.select({ status: payments.status }).from(payments).where(eq(payments.id, payment.id));
    if (current.status === "success" || current.status === "duplicate") {
      return { status: current.status, txRef }; // a concurrent call already settled it
    }

    if (locked.status === "paid") {
      // Money arrived twice for one obligation: record it, never double-count it.
      await tx
        .update(payments)
        .set({ status: "duplicate", verifiedAt: new Date(), providerReference: data?.reference ?? null })
        .where(eq(payments.id, payment.id));
      await audit(tx, { actorUserId: payment.userId, equbId: null, action: "payment.chapa.duplicate", metadata: { txRef } });
      return { status: "duplicate" as const, txRef };
    }

    await tx
      .update(payments)
      .set({
        status: "success",
        verifiedAt: new Date(),
        providerReference: data?.reference ?? null,
        paymentMethod: (data?.payment_method ?? data?.method ?? null) as string | null,
      })
      .where(and(eq(payments.id, payment.id), ne(payments.status, "success")));

    const contribution = await tx.query.contributions.findFirst({
      where: eq(contributions.id, payment.contributionId),
      with: { equb: true },
    });
    await settleContribution(tx, payment.contributionId, new Date());
    await audit(tx, {
      actorUserId: payment.userId,
      equbId: contribution?.equbId ?? null,
      action: "payment.chapa.verified",
      metadata: { txRef, providerReference: data?.reference ?? null },
    });
    await notify(tx, [payment.userId], {
      type: "payment_success",
      title: "Payment verified",
      message: `Chapa confirmed your ${formatMoney(payment.amount, "ETB")} contribution${contribution ? ` to ${contribution.equb.name}` : ""}.`,
      href: `/payments/result?tx_ref=${txRef}`,
      dedupeKey: `paid:${payment.id}`,
    });
    return { status: "success" as const, txRef };
  });
}

/** Payment + receipt data for the result page (owner only). */
export async function getPaymentForUser(user: User, txRef: string) {
  const p = await getDb().query.payments.findFirst({
    where: and(eq(payments.txRef, txRef), eq(payments.userId, user.id)),
    with: { contribution: { with: { equb: true, round: true } } },
  });
  return p ?? null;
}
