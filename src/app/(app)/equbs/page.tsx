import Link from "next/link";
import { ListOrdered, PlusCircle, UserPlus } from "lucide-react";
import PageHeader from "@/components/layout/PageHeader";
import { Badge, DemoBadge, EmptyState, Money, ProgressBar, StatusBadge, formatDate } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { listMyEqubs } from "@/lib/equb/queries";
import { FREQUENCY_LABEL } from "@/lib/equb/schedule";

export const metadata = { title: "My Equbs" };

const roleLabel = { organizer: "Organizer", member: "Member", "organizer+member": "Organizer · Member" };

export default async function MyEqubsPage() {
  const user = await requireUser();
  const equbs = await listMyEqubs(user);
  return (
    <>
      <PageHeader
        title="My Equbs"
        subtitle="Groups you organise or belong to. Roles are per group."
        actions={
          <>
            <Link href="/join" className="btn btn-outline"><UserPlus size={15} /> Join</Link>
            <Link href="/equbs/new" className="btn btn-primary"><PlusCircle size={15} /> Create</Link>
          </>
        }
      />
      {equbs.length === 0 ? (
        <div className="card">
          <EmptyState icon={ListOrdered} title="You are not in any Equb yet" text="Create one and share the invite code, or join with a code from your organizer." action={{ href: "/equbs/new", label: "Create an Equb" }} />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {equbs.map((e) => (
            <Link key={e.id} href={`/equbs/${e.id}`} className="card block text-inherit no-underline transition-shadow hover:shadow-md">
              <div className="card-body">
                <div className="mb-2 flex items-start justify-between gap-2">
                  <h2 className="m-0 text-[0.9375rem] font-semibold text-[var(--eq-heading)]">{e.name}</h2>
                  <StatusBadge status={e.status} />
                </div>
                <div className="mb-3 flex flex-wrap gap-1.5">
                  <Badge tone={e.paymentModel === "solana_spl" ? "gold" : "info"}>{e.paymentModel === "solana_spl" ? "Solana escrow" : "Chapa ETB"}</Badge>
                  <Badge>{roleLabel[e.role]}</Badge>
                  {e.isDemo && <DemoBadge />}
                </div>
                <dl className="m-0 mb-3 grid grid-cols-2 gap-2 text-[0.75rem]">
                  <div><dt className="text-[var(--eq-muted)]">Contribution</dt><dd className="m-0 font-medium text-[var(--eq-heading)]"><Money amount={e.contributionAmount} currency={e.currency} /></dd></div>
                  <div><dt className="text-[var(--eq-muted)]">Frequency</dt><dd className="m-0 font-medium text-[var(--eq-heading)]">{FREQUENCY_LABEL[e.frequency]}</dd></div>
                  <div><dt className="text-[var(--eq-muted)]">Your payout</dt><dd className="m-0 font-medium text-[var(--eq-heading)]">{e.myPayoutPosition ? `Round ${e.myPayoutPosition}` : "—"}</dd></div>
                  <div><dt className="text-[var(--eq-muted)]">Next due</dt><dd className="m-0 font-medium text-[var(--eq-heading)]">{e.status === "active" ? formatDate(e.nextDue) : "—"}</dd></div>
                </dl>
                {e.status === "active" ? (
                  <ProgressBar value={e.paidThisRound} max={e.memberCount} label={`Round ${e.currentRound} of ${e.maxMembers}`} />
                ) : (
                  <ProgressBar value={e.memberCount} max={e.maxMembers} label="Members" />
                )}
              </div>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
