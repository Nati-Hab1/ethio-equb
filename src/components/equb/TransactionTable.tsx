import Link from "next/link";
import { ExternalLink, ReceiptText } from "lucide-react";
import { Badge, DemoBadge, EmptyState, Money, StatusBadge, formatDate } from "@/components/ui";
import type { TransactionRow } from "@/lib/equb/queries";
import { explorerTxUrl, shortAddress } from "@/lib/solana/config";

/** Contribution payments and received payouts, each with its Solana Explorer proof link. */
export default function TransactionTable({ rows, compact = false }: { rows: TransactionRow[]; compact?: boolean }) {
  if (rows.length === 0) {
    return (
      <EmptyState
        icon={ReceiptText}
        title="No transactions yet"
        text="Payments you make and payouts you receive will appear here with their verification status."
      />
    );
  }
  return (
    <div className="overflow-x-auto">
      <table className="table">
        <thead>
          <tr>
            <th>Date</th>
            <th>Type</th>
            <th>Equb</th>
            <th>Amount</th>
            <th>Method</th>
            <th>Status</th>
            {!compact && <th>Proof</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((t) => {
            return (
              <tr key={`${t.kind}-${t.id}`}>
                <td className="whitespace-nowrap">{formatDate(t.createdAt, !compact)}</td>
                <td>
                  {t.kind === "contribution" ? "Contribution" : "Payout received"}
                  <span className="block text-[0.6875rem] text-[var(--eq-muted)]">Round {t.roundNumber}</span>
                </td>
                <td>
                  <Link href={`/equbs/${t.equbId}`} className="text-[var(--eq-heading)] no-underline hover:text-[var(--eq-primary)]">
                    {t.equbName}
                  </Link>
                  {t.isDemo && (
                    <span className="ml-1.5">
                      <DemoBadge />
                    </span>
                  )}
                </td>
                <td>
                  <Money amount={t.amount} currency={t.currency} className={t.kind === "payout" ? "font-medium text-[var(--eq-primary)]" : ""} />
                </td>
                <td>
                  <Badge tone="gold">Solana devnet</Badge>
                </td>
                <td>
                  <StatusBadge status={t.status} />
                </td>
                {!compact && (
                  <td className="text-[0.75rem]">
                    {t.solanaSignature ? (
                      <a href={explorerTxUrl(t.solanaSignature)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[var(--eq-primary)]">
                        {shortAddress(t.solanaSignature, 6)} <ExternalLink size={12} aria-hidden />
                      </a>
                    ) : (
                      "—"
                    )}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
