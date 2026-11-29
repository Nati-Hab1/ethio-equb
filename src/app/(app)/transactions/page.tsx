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
      <PageHeader title="Transactions" subtitle="Your on-chain contributions and the payouts you received." />
      <div className="card"><TransactionTable rows={rows} /></div>
      <p className="mt-4 mb-0 text-[0.75rem] text-[var(--eq-muted)]">
        Every row was read from Solana and confirmed against the Equb program before it was recorded. Click a signature to inspect it on Solana Explorer.
      </p>
    </>
  );
}
