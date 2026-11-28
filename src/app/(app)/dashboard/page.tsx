import Link from "next/link";
import { CalendarClock, CheckCircle2, Coins, HandCoins, ListOrdered, PlusCircle, UserPlus, Wallet } from "lucide-react";
import PageHeader from "@/components/layout/PageHeader";
import { DemoBadge, EmptyState, Money, ProgressBar, StatCard, StatusBadge, formatDate } from "@/components/ui";
import ContributionChart from "@/components/equb/ContributionChart";
import TransactionTable from "@/components/equb/TransactionTable";
import AiSummaryCard from "@/components/ai/AiSummaryCard";
import { requireUser } from "@/lib/auth/session";
import { getDashboard } from "@/lib/equb/queries";
import { isOverdue, relativeDays } from "@/lib/equb/schedule";

export const metadata = { title: "Overview" };

export default async function DashboardPage() {
  const user = await requireUser();
  const d = await getDashboard(user);
  const firstName = user.fullName.split(" ")[0];

  return (
    <>
      <PageHeader
        title={`Selam, ${firstName}`}
        subtitle="Your Equb savings at a glance. ETB and EQUSD are always shown separately."
        actions={
          <>
            <Link href="/join" className="btn btn-outline">
              <UserPlus size={15} /> Join Equb
            </Link>
            <Link href="/equbs/new" className="btn btn-primary">
              <PlusCircle size={15} /> Create Equb
            </Link>
          </>
        }
      />

      <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Active Equbs" value={d.activeCount} hint={`${d.openCount} forming`} icon={ListOrdered} />
        <StatCard label="Completed Equbs" value={d.completedCount} icon={CheckCircle2} />
        <StatCard
          label="Contributed (ETB)"
          value={<Money amount={d.totals.ETB} currency="ETB" />}
          hint="Verified Chapa payments"
          icon={Coins}
        />
        <StatCard
          label="Contributed (EQUSD)"
          value={<Money amount={d.totals.EQUSD} currency="EQUSD" />}
          hint="Devnet demo token, on-chain"
          icon={Wallet}
        />
      </div>

      <div className="mb-5 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="card xl:col-span-2">
          <div className="card-header">
            <h2 className="card-title">Upcoming contributions</h2>
            <CalendarClock size={16} className="text-[var(--eq-muted)]" aria-hidden />
          </div>
          {d.upcoming.length === 0 ? (
            <EmptyState
              icon={CheckCircle2}
              title="Nothing due right now"
              text="You have no unpaid contributions in the current round of your active Equbs."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th>Equb</th>
                    <th>Round</th>
                    <th>Amount</th>
                    <th>Due</th>
                    <th>Status</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {d.upcoming.map((c) => {
                    const overdue = isOverdue(c.dueDate, c.graceDays);
                    return (
                      <tr key={c.id}>
                        <td className="font-medium text-[var(--eq-heading)]">{c.equbName}</td>
                        <td>{c.roundNumber}</td>
                        <td>
                          <Money amount={c.amount} currency={c.currency} />
                        </td>
                        <td>
                          {formatDate(c.dueDate)}{" "}
                          <span className="text-[var(--eq-muted)]">({relativeDays(c.dueDate)})</span>
                        </td>
                        <td>
                          <StatusBadge status={overdue ? "overdue" : c.status} />
                        </td>
                        <td className="text-right">
                          <Link
                            href={c.paymentModel === "chapa_etb" ? `/contributions/${c.id}/checkout` : `/equbs/${c.equbId}#contribute`}
                            className="btn btn-primary btn-sm"
                          >
                            Pay
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <AiSummaryCard scope={{ kind: "dashboard" }} />
      </div>

      <div className="mb-5 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="card xl:col-span-2">
          <div className="card-header">
            <h2 className="card-title">Active groups</h2>
            <Link href="/equbs" className="text-[0.75rem] text-[var(--eq-primary)] no-underline">
              View all
            </Link>
          </div>
          {d.equbs.length === 0 ? (
            <EmptyState
              icon={ListOrdered}
              title="No Equbs yet"
              text="Create a savings group for your family, colleagues or neighbours — or join one with an invite code."
              action={{ href: "/equbs/new", label: "Create your first Equb" }}
            />
          ) : (
            <ul className="m-0 list-none divide-y divide-[var(--eq-border)] p-0">
              {d.equbs.slice(0, 5).map((e) => (
                <li key={e.id} className="px-5 py-4">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <Link href={`/equbs/${e.id}`} className="font-medium text-[var(--eq-heading)] no-underline hover:text-[var(--eq-primary)]">
                      {e.name}
                    </Link>
                    <div className="flex items-center gap-1.5">
                      {e.isDemo && <DemoBadge />}
                      <StatusBadge status={e.status} />
                    </div>
                  </div>
                  <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-[0.75rem] text-[var(--eq-muted)]">
                    <span>
                      <Money amount={e.contributionAmount} currency={e.currency} /> · {e.frequency}
                    </span>
                    <span>{e.paymentModel === "solana_spl" ? "Solana escrow" : "Chapa ETB"}</span>
                    {e.myPayoutPosition && <span>Your payout: round {e.myPayoutPosition}</span>}
                  </div>
                  {e.status === "active" ? (
                    <ProgressBar value={e.paidThisRound} max={e.memberCount} label={`Round ${e.currentRound} contributions`} />
                  ) : e.status === "open" ? (
                    <ProgressBar value={e.memberCount} max={e.maxMembers} label="Members joined" />
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Upcoming payouts to you</h2>
            <HandCoins size={16} className="text-[var(--eq-muted)]" aria-hidden />
          </div>
          <div className="card-body">
            {d.upcomingPayouts.length === 0 ? (
              <p className="m-0 text-[0.8125rem] text-[var(--eq-muted)]">No scheduled payouts in active Equbs.</p>
            ) : (
              <ul className="m-0 list-none space-y-3 p-0">
                {d.upcomingPayouts.map((p) => (
                  <li key={p.roundId} className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="m-0 truncate font-medium text-[var(--eq-heading)]">{p.equbName}</p>
                      <p className="m-0 text-[0.75rem] text-[var(--eq-muted)]">
                        Round {p.roundNumber} · est. {formatDate(p.dueDate)}
                      </p>
                    </div>
                    <div className="text-right">
                      <Money amount={p.expectedAmount} currency={p.currency} className="font-medium" />
                      <div className="mt-0.5">
                        <StatusBadge status={p.status} />
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Verified contributions by month</h2>
          </div>
          <div className="card-body">
            <ContributionChart
              data={d.months.map((m) => ({ label: m.label, ETB: m.ETB.toString(), EQUSD: m.EQUSD.toString() }))}
            />
          </div>
        </div>
        <div className="card xl:col-span-2">
          <div className="card-header">
            <h2 className="card-title">Recent transactions</h2>
            <Link href="/transactions" className="text-[0.75rem] text-[var(--eq-primary)] no-underline">
              View all
            </Link>
          </div>
          <TransactionTable rows={d.recent} compact />
        </div>
      </div>
    </>
  );
}
