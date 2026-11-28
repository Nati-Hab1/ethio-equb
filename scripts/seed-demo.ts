/**
 * Seeds an ETB demo Equb so judges can explore dashboards and make a REAL
 * Chapa test-mode payment.
 *
 *   npm run demo:seed -- --viewer-email you@example.com
 *
 * - The viewer (an existing app user; sign in once first) becomes the organizer
 *   and member #4 of "Merkato Traders Equb (demo)".
 * - Three demo members' round-1 contributions are inserted as SEEDED payments:
 *   payment_method = "seeded-demo (no money moved)", Equb flagged is_demo.
 *   The UI shows a "Demo data" badge. They are not Chapa transactions.
 * - The viewer's own round-1 contribution is left unpaid so you can pay it
 *   through the real Chapa test checkout, which then completes the round.
 */
import { and, eq } from "drizzle-orm";
import "./lib/env";

async function main() {
  const { getDb } = await import("@/lib/db/client");
  const schema = await import("@/lib/db/schema");
  const svc = await import("@/lib/equb/service");
  const { createEqubSchema } = await import("@/lib/validation/schemas");
  const db = getDb();

  const idx = process.argv.indexOf("--viewer-email");
  const email = idx > 0 ? process.argv[idx + 1] : null;
  if (!email) throw new Error("Usage: npm run demo:seed -- --viewer-email you@example.com (sign in to the app once first)");
  const viewer = await db.query.users.findFirst({ where: eq(schema.users.email, email) });
  if (!viewer) throw new Error(`No app user with email ${email}. Sign in once first.`);

  const demo = [];
  for (const [key, name] of [["etb-1", "Hana Wolde (demo)"], ["etb-2", "Kebede Tadesse (demo)"], ["etb-3", "Sara Mekonnen (demo)"]]) {
    const [u] = await db
      .insert(schema.users)
      .values({ clerkUserId: `demo_${key}`, fullName: name, email: `${key}@demo.equb.invalid`, isDemo: true })
      .onConflictDoUpdate({ target: schema.users.clerkUserId, set: { fullName: name } })
      .returning();
    demo.push(u);
  }

  const equb = await svc.createEqub(
    viewer,
    createEqubSchema.parse({
      name: "Merkato Traders Equb (demo)",
      description: "Shop owners in Merkato saving 500 ETB a week. Seeded demo group — three members' payments are simulated.",
      rules: "500 ETB every week via Chapa (telebirr / CBE Birr / card). Payment due by Friday; 1 day grace. Organizer records payouts after transferring.",
      paymentModel: "chapa_etb",
      contributionAmount: "500",
      frequency: "weekly",
      maxMembers: 4,
      graceDays: 1,
      startDate: new Date().toISOString(),
    }),
  );
  await db.update(schema.equbs).set({ isDemo: true }).where(eq(schema.equbs.id, equb.id));
  for (const u of demo) await svc.joinEtbEqub(u, equb.inviteCode);
  // Viewer collects last (position 4) so the demo shows other members' payouts first.
  const ids = (await svc.listMemberIdsInOrder(equb.id)).map((r) => r.id);
  await svc.setEtbPayoutOrder(viewer, equb.id, [...ids.slice(1), ids[0]]);
  await svc.startEtbEqub(viewer, equb.id);

  const round1 = await db.query.rounds.findFirst({ where: and(eq(schema.rounds.equbId, equb.id), eq(schema.rounds.roundNumber, 1)), with: { contributions: { with: { member: true } } } });
  await db.transaction(async (tx) => {
    for (const c of round1!.contributions.filter((c) => c.member.userId !== viewer.id)) {
      await tx.insert(schema.payments).values({
        contributionId: c.id,
        userId: c.member.userId,
        provider: "chapa",
        amount: c.amount,
        currency: "ETB",
        txRef: `eq-seed-${c.id}`,
        paymentMethod: "seeded-demo (no money moved)",
        status: "success",
        verifiedAt: new Date(),
      });
      await svc.settleContribution(tx, c.id, new Date());
    }
  });
  console.log(`Seeded ETB demo Equb ${equb.id} (invite ${equb.inviteCode}). Your round-1 contribution is unpaid: pay it via Chapa test checkout.`);
  process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(1); });
