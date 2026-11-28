import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, Clock, XCircle } from "lucide-react";
import PageHeader from "@/components/layout/PageHeader";
import { Alert, Badge, Money, StatusBadge, formatDate } from "@/components/ui";
import CheckStatusButton from "@/components/payments/CheckStatusButton";
import { requireUser } from "@/lib/auth/session";
import { getPaymentForUser, verifyAndSettlePayment } from "@/lib/payments/chapa/service";
import { chapaTestMode } from "@/lib/payments/chapa/client";
import { txRefSchema } from "@/lib/validation/schemas";

export const metadata = { title: "Payment result" };

/**
 * Chapa return_url target. The page re-verifies with Chapa server-side on load
 * (reconciliation), so the status shown here never comes from redirect params.
 */
export default async function PaymentResultPage({ searchParams }: { searchParams: Promise<{ tx_ref?: string }> }) {
  const user = await requireUser();
  const ref = txRefSchema.safeParse((await searchParams).tx_ref);
  if (!ref.success) notFound();
  let payment = await getPaymentForUser(user, ref.data);
  if (!payment) notFound();
  if (payment.status === "pending") {
    await verifyAndSettlePayment(ref.data).catch(() => null);
    payment = (await getPaymentForUser(user, ref.data))!;
  }
  const c = payment.contribution;
  const icon =
    payment.status === "success" ? <CheckCircle2 size={36} className="text-[var(--eq-success)]" /> :
    payment.status === "pending" ? <Clock size={36} className="text-[var(--eq-info)]" /> :
    <XCircle size={36} className="text-[var(--eq-danger)]" />;
  const headline = { success: "Payment verified", pending: "Waiting for confirmation", failed: "Payment not completed", cancelled: "Payment cancelled", duplicate: "Duplicate payment detected" }[payment.status];

  return (
    <>
      <PageHeader title="Payment" breadcrumbs={[{ label: "Transactions", href: "/transactions" }, { label: "Receipt" }]} />
      <div className="card mx-auto max-w-xl" data-testid="payment-receipt">
        <div className="card-body space-y-5">
          <div className="flex flex-col items-center text-center">
            {icon}
            <h2 className="mt-2 mb-1 text-[1.125rem] font-semibold text-[var(--eq-heading)]">{headline}</h2>
            <p className="m-0 text-[0.8125rem] text-[var(--eq-muted)]">
              {payment.status === "success" ? "Chapa confirmed this payment and your contribution is marked paid." :
               payment.status === "pending" ? "Chapa has not confirmed this payment yet. If you completed it, check again in a moment." :
               payment.status === "duplicate" ? "This obligation was already paid. Contact your organizer for a refund of the extra payment." :
               "No money was recorded for this attempt. You can retry from the Equb page."}
            </p>
            {chapaTestMode() && <div className="mt-2"><Badge tone="warning">Chapa test mode — not real money</Badge></div>}
          </div>
          <dl className="m-0 divide-y divide-[var(--eq-border)] rounded-lg border border-[var(--eq-border)] text-[0.8125rem]">
            {[
              ["Status", <StatusBadge key="s" status={payment.status} />],
              ["Amount", <Money key="a" amount={payment.amount} currency={payment.currency} />],
              ["Equb", c.equb.name],
              ["Round", c.round.roundNumber],
              ["Our reference (tx_ref)", <span key="r" className="font-mono text-[0.75rem]">{payment.txRef}</span>],
              ["Chapa reference", payment.providerReference ?? "—"],
              ["Method", payment.paymentMethod ?? "—"],
              ["Created", formatDate(payment.createdAt, true)],
              ["Verified with Chapa", formatDate(payment.verifiedAt, true)],
            ].map(([k, v], i) => (
              <div key={i} className="flex justify-between gap-4 px-4 py-2.5"><dt className="text-[var(--eq-muted)]">{k}</dt><dd className="m-0 text-right font-medium break-all text-[var(--eq-heading)]">{v}</dd></div>
            ))}
          </dl>
          {payment.failureReason && <Alert tone="warning">Reason: {payment.failureReason}</Alert>}
          <div className="flex flex-wrap justify-center gap-2">
            {payment.status === "pending" && <CheckStatusButton txRef={payment.txRef} />}
            {(payment.status === "failed" || payment.status === "cancelled") && c.status !== "paid" && (
              <Link href={`/contributions/${c.id}/checkout`} className="btn btn-primary">Retry payment</Link>
            )}
            <Link href={`/equbs/${c.equbId}`} className="btn btn-outline">Back to Equb</Link>
          </div>
        </div>
      </div>
    </>
  );
}
