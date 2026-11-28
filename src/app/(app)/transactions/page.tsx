import PageHeader from "@/components/layout/PageHeader";
import TransactionTable from "@/components/equb/TransactionTable";
import { requireUser } from "@/lib/auth/session";
import { getTransactions } from "@/lib/equb/queries";

export const metadata = { title: "Transactions" };

export default async function TransactionsPage() {
  const user = await requireUser();
  const rows = await getTransactions(user);
  return (
    <>
      <PageHeader title="Transactions" subtitle="Your contribution payments and the payouts you received. Each row shows how it was verified." />
      <div className="card"><TransactionTable rows={rows} /></div>
      <div className="mt-4 grid gap-3 text-[0.75rem] text-[var(--eq-muted)] md:grid-cols-3">
        <p className="m-0"><strong className="text-[var(--eq-heading)]">Solana devnet:</strong> confirmed on-chain by the Equb program. Click the signature to inspect it on Solana Explorer.</p>
        <p className="m-0"><strong className="text-[var(--eq-heading)]">Chapa (ETB):</strong> verified by our server with Chapa&apos;s verify API. Funds are not held on-chain.</p>
        <p className="m-0"><strong className="text-[var(--eq-heading)]">Manual record:</strong> an ETB payout the organizer reported. It is not independently verified.</p>
      </div>
    </>
  );
}
