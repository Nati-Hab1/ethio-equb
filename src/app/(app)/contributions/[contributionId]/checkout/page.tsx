import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import PageHeader from "@/components/layout/PageHeader";
import { Alert, Badge, Money, StatusBadge, formatDate } from "@/components/ui";
import ChapaCheckoutButton from "@/components/payments/ChapaCheckoutButton";
import { requireUser } from "@/lib/auth/session";
import { getContributionForCheckout } from "@/lib/equb/service";
import { chapaConfigured, chapaTestMode } from "@/lib/payments/chapa/client";
import { isOverdue, relativeDays } from "@/lib/equb/schedule";
import { uuidSchema } from "@/lib/validation/schemas";
import { getDb } from "@/lib/db/client";
import { payments } from "@/lib/db/schema";
import { desc, eq } from "drizzle-orm";

export const metadata = { title: "Contribution checkout" };

export default async function CheckoutPage({ params }: { params: Promise<{ contributionId: string }> }) {
  const user = await requireUser();
  const { contributionId } = await params;
  if (!uuidSchema.safeParse(contributionId).success) notFound();
  const c = await getContributionForCheckout(user, contributionId).catch(() => notFound());
  if (c.equb.paymentModel !== "chapa_etb") redirect(`/equbs/${c.equbId}#contribute`);
  const attempts = await getDb().query.payments.findMany({ where: eq(payments.contributionId, c.id), orderBy: desc(payments.createdAt), limit: 5 });
  const isCurrent = c.round.roundNumber === c.equb.currentRound && c.equb.status === "active";

  return (
    <>
      <PageHeader title="Pay contribution" breadcrumbs={[{ label: c.equb.name, href: `/equbs/${c.equbId}` }, { label: "Checkout" }]} />
      <div className="grid max-w-4xl grid-cols-1 gap-4 md:grid-cols-5">
        <div className="card md:col-span-3">
          <div className="card-header"><h2 className="card-title">Summary</h2>{chapaTestMode() && <Badge tone="warning">Chapa test mode — no real money</Badge>}</div>
          <div className="card-body space-y-4">
            <dl className="m-0 space-y-2 text-[0.8125rem]">
              {[
                ["Equb", c.equb.name],
                ["Round", `${c.round.roundNumber} of ${c.equb.maxMembers}`],
                ["Due", `${formatDate(c.dueDate)} (${relativeDays(c.dueDate)})`],
                ["Status", <StatusBadge key="s" status={c.status !== "paid" && isOverdue(c.dueDate, c.equb.graceDays) ? "overdue" : c.status} />],
              ].map(([k, v], i) => (
                <div key={i} className="flex justify-between gap-4"><dt className="text-[var(--eq-muted)]">{k}</dt><dd className="m-0 text-right font-medium text-[var(--eq-heading)]">{v}</dd></div>
              ))}
              <div className="flex justify-between gap-4 border-t border-[var(--eq-border)] pt-3"><dt className="font-medium">Amount</dt><dd className="m-0 text-[1.125rem] font-semibold text-[var(--eq-heading)]"><Money amount={c.amount} currency="ETB" /></dd></div>
            </dl>
            {c.status === "paid" ? (
              <Alert tone="success">This contribution is paid and verified.</Alert>
            ) : !isCurrent ? (
              <Alert tone="warning">Only the current round&apos;s contribution can be paid.</Alert>
            ) : !chapaConfigured() ? (
              <Alert tone="warning">ETB payments are not configured on this server (missing Chapa key).</Alert>
            ) : (
              <ChapaCheckoutButton contributionId={c.id} />
            )}
            <p className="help m-0">You will be redirected to Chapa&apos;s secure checkout (telebirr, CBE Birr, M-Pesa, cards). Equb never sees your card or mobile-money PIN. Your contribution is marked paid only after our server verifies the payment with Chapa.</p>
          </div>
        </div>
        <div className="card h-fit md:col-span-2">
          <div className="card-header"><h2 className="card-title">Payment attempts</h2></div>
          <div className="card-body">
            {attempts.length === 0 ? <p className="m-0 text-[0.8125rem] text-[var(--eq-muted)]">No attempts yet.</p> : (
              <ul className="m-0 list-none space-y-2 p-0 text-[0.75rem]">
                {attempts.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-2">
                    <Link href={`/payments/result?tx_ref=${p.txRef}`} className="truncate font-mono text-[var(--eq-primary)]">{p.txRef.slice(0, 15)}…</Link>
                    <StatusBadge status={p.status} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
