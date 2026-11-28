import Link from "next/link";
import { redirect } from "next/navigation";
import { SearchX } from "lucide-react";
import PageHeader from "@/components/layout/PageHeader";
import { Alert, Badge, EmptyState, Money, StatusBadge, formatDate } from "@/components/ui";
import JoinEtbButton from "@/components/equb/JoinEtbButton";
import SolanaEqubActions from "@/components/wallet/SolanaEqubActions";
import { requireUser } from "@/lib/auth/session";
import { getInvitePreview } from "@/lib/equb/service";
import { getMyVerifiedWallet } from "@/lib/equb/queries";
import { potPerRound } from "@/lib/equb/money";
import { buildSchedule, FREQUENCY_LABEL } from "@/lib/equb/schedule";
import { inviteCodeSchema } from "@/lib/validation/schemas";
import { rateLimit } from "@/lib/rate-limit";

export const metadata = { title: "Invitation" };

export default async function InvitePage({ params }: { params: Promise<{ code: string }> }) {
  const user = await requireUser();
  const parsed = inviteCodeSchema.safeParse((await params).code);
  // Invite lookups are rate limited to make code enumeration impractical.
  rateLimit(`invite:${user.id}`, 30, 60_000);
  const equb = parsed.success ? await getInvitePreview(parsed.data) : null;

  if (!equb) {
    return (
      <div className="card mx-auto max-w-lg">
        <EmptyState icon={SearchX} title="Invite not found" text="Check the code with your organizer. Codes are 8 characters." action={{ href: "/join", label: "Try another code" }} />
      </div>
    );
  }
  const active = equb.members.filter((m) => m.status === "active");
  if (active.some((m) => m.userId === user.id)) redirect(`/equbs/${equb.id}`);

  const seats = equb.maxMembers;
  const pot = potPerRound(equb.contributionAmount, seats);
  const schedule = buildSchedule(equb.startDate > new Date() ? equb.startDate : new Date(), equb.frequency, seats);
  const full = active.length >= seats;
  const joinable = equb.status === "open" && !full;
  const wallet = equb.paymentModel === "solana_spl" ? await getMyVerifiedWallet(user.id) : null;
  const firstName = (n: string) => n.split(" ")[0];

  return (
    <>
      <PageHeader
        title={equb.name}
        subtitle={<>Organised by {equb.organizer.fullName} · invite code <span className="font-mono">{equb.inviteCode}</span></>}
        breadcrumbs={[{ label: "Join", href: "/join" }, { label: "Invitation" }]}
        actions={<StatusBadge status={equb.status} />}
      />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="card lg:col-span-2">
          <div className="card-header"><h2 className="card-title">Terms</h2><Badge tone={equb.paymentModel === "solana_spl" ? "gold" : "info"}>{equb.paymentModel === "solana_spl" ? "Solana escrow · EQUSD devnet" : "Chapa · ETB"}</Badge></div>
          <div className="card-body space-y-4">
            {equb.description && <p className="m-0 text-[0.8125rem]">{equb.description}</p>}
            <dl className="m-0 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                ["You contribute", <Money key="a" amount={equb.contributionAmount} currency={equb.currency} />],
                ["Frequency", FREQUENCY_LABEL[equb.frequency]],
                ["Your payout", <Money key="b" amount={pot} currency={equb.currency} />],
                ["Members", `${active.length}/${seats}`],
              ].map(([k, v], i) => (
                <div key={i} className="rounded-lg bg-[#faf9f6] p-3">
                  <dt className="text-[0.6875rem] tracking-wide text-[var(--eq-muted)] uppercase">{k}</dt>
                  <dd className="m-0 mt-1 font-medium text-[var(--eq-heading)]">{v}</dd>
                </div>
              ))}
            </dl>
            <div>
              <h3 className="mb-2 text-[0.8125rem] font-semibold text-[var(--eq-heading)]">Payout order (so far)</h3>
              <ol className="m-0 space-y-1 pl-5 text-[0.8125rem]">
                {schedule.map((r) => {
                  const m = active.find((x) => x.payoutPosition === r.roundNumber);
                  return (
                    <li key={r.roundNumber}>
                      Round {r.roundNumber} (est. {formatDate(r.dueDate)}): {m ? firstName(m.user.fullName) : <span className="text-[var(--eq-muted)]">open seat{r.roundNumber === active.length + 1 ? " — you, if you join now" : ""}</span>}
                    </li>
                  );
                })}
              </ol>
              <p className="help">The organizer may reorder seats before the Equb starts. Order is locked at start.</p>
            </div>
            {equb.rules && (
              <div>
                <h3 className="mb-1 text-[0.8125rem] font-semibold text-[var(--eq-heading)]">Group rules</h3>
                <p className="m-0 text-[0.8125rem] whitespace-pre-line">{equb.rules}</p>
              </div>
            )}
            <p className="m-0 text-[0.75rem] text-[var(--eq-muted)]">Grace period for late contributions: {equb.graceDays} day(s).</p>
          </div>
        </div>

        <div className="card h-fit">
          <div className="card-header"><h2 className="card-title">Join</h2></div>
          <div className="card-body space-y-3">
            {!joinable ? (
              <Alert tone="warning">{full ? "This Equb is full." : equb.status === "pending_chain" ? "The organizer has not finished creating this Equb on Solana yet." : "This Equb has already started and is closed to new members."}</Alert>
            ) : equb.paymentModel === "chapa_etb" ? (
              <>
                <p className="m-0 text-[0.8125rem]">You will pay each round in ETB through Chapa (telebirr, CBE Birr, cards). No crypto wallet needed.</p>
                <JoinEtbButton code={equb.inviteCode} />
              </>
            ) : (
              <>
                <Alert tone="info">Solana Equbs record membership on-chain. You need a verified wallet holding EQUSD devnet tokens for contributions.</Alert>
                {!wallet ? (
                  <Link href="/settings#wallet" className="btn btn-primary w-full">Verify a wallet first</Link>
                ) : (
                  <SolanaEqubActions mode="join" equb={{ id: equb.id, solanaAddress: equb.solanaAddress!, mint: equb.solanaMint!, currentRound: 0 }} verifiedWallet={wallet.address} />
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
