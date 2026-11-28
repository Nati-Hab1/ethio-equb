import Link from "next/link";
import { ExternalLink, Link2, ShieldCheck } from "lucide-react";
import PageHeader from "@/components/layout/PageHeader";
import { Alert, Badge, DemoBadge, InsightList, Money, ProgressBar, StatusBadge, formatDate } from "@/components/ui";
import AiSummaryCard from "@/components/ai/AiSummaryCard";
import InviteCard from "@/components/equb/InviteCard";
import EtbOrganizerActions from "@/components/equb/EtbOrganizerActions";
import PayoutOrderEditor from "@/components/equb/PayoutOrderEditor";
import SolanaEqubActions from "@/components/wallet/SolanaEqubActions";
import { requireUser } from "@/lib/auth/session";
import { getEqubDetail, getMyVerifiedWallet } from "@/lib/equb/queries";
import { potPerRound } from "@/lib/equb/money";
import { FREQUENCY_LABEL, isOverdue, relativeDays } from "@/lib/equb/schedule";
import { explorerAddressUrl, explorerTxUrl, publicSolanaConfig, shortAddress } from "@/lib/solana/config";
import { uuidSchema } from "@/lib/validation/schemas";
import { notFound } from "next/navigation";

export const metadata = { title: "Equb" };

export default async function EqubDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ equbId: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const user = await requireUser();
  const { equbId } = await params;
  const sp = await searchParams;
  if (!uuidSchema.safeParse(equbId).success) notFound();
  const d = await getEqubDetail(equbId, user).catch((e) => {
    if (e?.code === "NOT_FOUND") notFound();
    throw e;
  });
  const { equb, access, activeMembers, currentRound } = d;
  const isSolana = equb.paymentModel === "solana_spl";
  const wallet = isSolana ? await getMyVerifiedWallet(user.id) : null;
  const pot = potPerRound(equb.contributionAmount, equb.maxMembers);
  const memberById = new Map(activeMembers.map((m) => [m.id, m]));
  const paidCount = currentRound?.contributions.filter((c) => c.status === "paid").length ?? 0;
  const myContribution = currentRound?.contributions.find((c) => c.memberId === access.membership?.id);
  const roundOverdue = currentRound ? isOverdue(currentRound.dueDate, equb.graceDays) : false;
  const walletOf = (userId: string) => d.memberWallets.find((w) => w.userId === userId)?.address;
  const totalConfirmed = equb.rounds.reduce((s, r) => s + r.confirmedAmount, 0n);
  const totalExpected = pot * BigInt(equb.maxMembers);
  const solanaEqub = isSolana && equb.solanaAddress
    ? { id: equb.id, solanaAddress: equb.solanaAddress, mint: equb.solanaMint!, currentRound: equb.currentRound }
    : null;

  return (
    <>
      <PageHeader
        title={equb.name}
        subtitle={
          <span className="inline-flex flex-wrap items-center gap-1.5">
            Organised by {equb.organizer.fullName}
            {access.isOrganizer && <Badge tone="gold">You organise this</Badge>}
            {equb.isDemo && <DemoBadge />}
          </span>
        }
        breadcrumbs={[{ label: "My Equbs", href: "/equbs" }, { label: equb.name }]}
        actions={
          <>
            <Badge tone={isSolana ? "gold" : "info"}>{isSolana ? "Solana escrow · EQUSD devnet" : "Chapa · ETB"}</Badge>
            <StatusBadge status={equb.status} />
          </>
        }
      />

      {sp.created && <div className="mb-4"><Alert tone="success">Equb created.{isSolana ? " Next: sign the transaction below to create it on Solana devnet." : " Share the invite code with your members."}</Alert></div>}
      {sp.joined && <div className="mb-4"><Alert tone="success">You joined {equb.name}.</Alert></div>}

      {/* Key figures */}
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
        {[
          ["Contribution", <Money key="c" amount={equb.contributionAmount} currency={equb.currency} />],
          ["Pot per round", <Money key="p" amount={pot} currency={equb.currency} />],
          ["Frequency", FREQUENCY_LABEL[equb.frequency]],
          ["Round", equb.status === "active" ? `${equb.currentRound} of ${equb.maxMembers}` : equb.status === "completed" ? `${equb.maxMembers} of ${equb.maxMembers}` : `— of ${equb.maxMembers}`],
          ["Confirmed / expected", <span key="t"><Money amount={totalConfirmed} currency={equb.currency} /> <span className="text-[var(--eq-muted)]">/ {totalExpected === 0n ? "—" : <Money amount={totalExpected} currency={equb.currency} />}</span></span>],
        ].map(([k, v], i) => (
          <div key={i} className="card"><div className="card-body !py-3.5"><p className="m-0 text-[0.6875rem] tracking-wide text-[var(--eq-muted)] uppercase">{k}</p><div className="mt-1 text-[0.875rem] font-semibold text-[var(--eq-heading)]">{v}</div></div></div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          {/* Lifecycle actions */}
          {equb.status === "pending_chain" && access.isOrganizer && (
            <div className="card">
              <div className="card-header"><h2 className="card-title">Create on Solana</h2></div>
              <div className="card-body space-y-3">
                <p className="m-0 text-[0.8125rem]">Your verified wallet signs one transaction that creates the Equb account, its program-owned escrow vault, and registers you as member #1.</p>
                {wallet ? (
                  <SolanaEqubActions mode="initialize" equb={{ id: equb.id, solanaAddress: equb.solanaAddress ?? "", mint: equb.solanaMint!, currentRound: 0 }} verifiedWallet={wallet.address} initParams={{ seed: equb.solanaEqubSeed!.toString(), contributionAmount: equb.contributionAmount.toString(), maxMembers: equb.maxMembers, frequency: equb.frequency, graceDays: equb.graceDays }} />
                ) : (
                  <Link href="/settings#wallet" className="btn btn-primary">Verify your wallet</Link>
                )}
              </div>
            </div>
          )}

          {equb.status === "open" && (
            <div className="card">
              <div className="card-header"><h2 className="card-title">Members & payout order</h2><span className="text-[0.75rem] text-[var(--eq-muted)]">{activeMembers.length}/{equb.maxMembers} joined</span></div>
              <div className="card-body space-y-4">
                <ProgressBar value={activeMembers.length} max={equb.maxMembers} label="Seats filled" />
                <PayoutOrderEditor
                  equbId={equb.id}
                  editable={access.isOrganizer}
                  model={equb.paymentModel}
                  members={activeMembers.map((m) => ({ id: m.id, name: m.user.fullName, wallet: m.walletAddress }))}
                  solanaEqub={solanaEqub}
                  verifiedWallet={wallet?.address ?? null}
                />
                {access.isOrganizer && (
                  activeMembers.length < equb.maxMembers ? (
                    <Alert tone="info">Start becomes available when all {equb.maxMembers} seats are filled.</Alert>
                  ) : isSolana ? (
                    solanaEqub && wallet && <SolanaEqubActions mode="start" equb={solanaEqub} verifiedWallet={wallet.address} />
                  ) : (
                    <EtbOrganizerActions mode="start" equbId={equb.id} />
                  )
                )}
              </div>
            </div>
          )}

          {currentRound && equb.status === "active" && (
            <div className="card" id="contribute">
              <div className="card-header">
                <h2 className="card-title">Round {currentRound.roundNumber}: {memberById.get(currentRound.recipientMemberId)?.user.fullName} receives the pot</h2>
                <StatusBadge status={currentRound.status === "collecting" && roundOverdue ? "overdue" : currentRound.status} />
              </div>
              <div className="card-body space-y-4">
                <ProgressBar value={paidCount} max={currentRound.contributions.length} label={`Contributions confirmed · due ${formatDate(currentRound.dueDate)} (${relativeDays(currentRound.dueDate)})`} />
                <div className="overflow-x-auto rounded-lg border border-[var(--eq-border)]">
                  <table className="table">
                    <thead><tr><th>Member</th><th>Status</th><th>Paid</th><th>Proof</th></tr></thead>
                    <tbody>
                      {currentRound.contributions.map((c) => {
                        const m = memberById.get(c.memberId);
                        const proof = c.payments.find((p) => p.status === "success");
                        return (
                          <tr key={c.id}>
                            <td className="font-medium text-[var(--eq-heading)]">{m?.user.fullName ?? "Member"}{c.memberId === access.membership?.id && <span className="ml-1 text-[0.6875rem] text-[var(--eq-muted)]">(you)</span>}</td>
                            <td><StatusBadge status={c.status !== "paid" && roundOverdue ? "overdue" : c.status} /></td>
                            <td>{formatDate(c.paidAt, true)}</td>
                            <td className="text-[0.75rem]">
                              {proof?.solanaSignature ? (
                                <a href={explorerTxUrl(proof.solanaSignature)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[var(--eq-primary)]">{shortAddress(proof.solanaSignature, 5)} <ExternalLink size={11} /></a>
                              ) : proof ? <span className="inline-flex items-center gap-1 text-[var(--eq-muted)]"><ShieldCheck size={12} /> Chapa verified</span> : "—"}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {myContribution && myContribution.status !== "paid" && (
                  isSolana ? (
                    solanaEqub && wallet ? (
                      <SolanaEqubActions mode="contribute" equb={solanaEqub} verifiedWallet={wallet.address} amount={equb.contributionAmount.toString()} />
                    ) : <Link href="/settings#wallet" className="btn btn-primary">Verify your wallet to contribute</Link>
                  ) : (
                    <Link href={`/contributions/${myContribution.id}/checkout`} className="btn btn-primary">Pay <Money amount={myContribution.amount} currency="ETB" /> with Chapa</Link>
                  )
                )}

                {currentRound.status === "payout_ready" && (
                  isSolana ? (
                    solanaEqub && wallet && access.isMember ? (
                      <SolanaEqubActions mode="payout" equb={solanaEqub} verifiedWallet={wallet.address} recipientWallet={memberById.get(currentRound.recipientMemberId)?.walletAddress ?? ""} />
                    ) : <Alert tone="info">Fully funded. Any member can release the payout from their verified wallet.</Alert>
                  ) : access.isOrganizer ? (
                    <EtbOrganizerActions mode="payout" equbId={equb.id} roundNumber={currentRound.roundNumber} />
                  ) : (
                    <Alert tone="info">Fully funded. The organizer records the ETB payout once it has been transferred.</Alert>
                  )
                )}
              </div>
            </div>
          )}

          {/* Stalled-round safety valve (Solana): contributors reclaim their own deposit after deadline + grace. */}
          {isSolana && solanaEqub && wallet && access.isMember && currentRound && myContribution?.status === "paid" &&
            ((equb.status === "active" && currentRound.status === "collecting" && roundOverdue) || equb.status === "cancelled") && (
            <div className="card">
              <div className="card-header"><h2 className="card-title">Round stalled — reclaim your deposit</h2></div>
              <div className="card-body space-y-3">
                <p className="m-0 text-[0.8125rem]">This round passed its deadline plus grace period without every contribution. The program lets each contributor of this round withdraw exactly their own deposit. Doing so cancels the Equb for everyone; earlier payouts are unaffected.</p>
                <SolanaEqubActions mode="refund" equb={solanaEqub} verifiedWallet={wallet.address} />
              </div>
            </div>
          )}

          {/* Payout schedule */}
          <div className="card">
            <div className="card-header"><h2 className="card-title">Payout schedule</h2><span className="text-[0.75rem] text-[var(--eq-muted)]">Times in Addis Ababa (EAT)</span></div>
            <div className="overflow-x-auto">
              <table className="table">
                <thead><tr><th>Round</th><th>Recipient</th><th>Due</th><th>Collected</th><th>Status</th><th>Payout proof</th></tr></thead>
                <tbody>
                  {equb.rounds.length === 0 ? (
                    activeMembers.map((m) => (
                      <tr key={m.id}><td>{m.payoutPosition}</td><td>{m.user.fullName}</td><td className="text-[var(--eq-muted)]">After start</td><td>—</td><td><StatusBadge status="upcoming" /></td><td>—</td></tr>
                    ))
                  ) : equb.rounds.map((r) => (
                    <tr key={r.id}>
                      <td>{r.roundNumber}</td>
                      <td>{memberById.get(r.recipientMemberId)?.user.fullName ?? "Member"}</td>
                      <td>{formatDate(r.dueDate)}</td>
                      <td className="tabular"><Money amount={r.confirmedAmount} currency={equb.currency} /></td>
                      <td><StatusBadge status={r.status} /></td>
                      <td className="text-[0.75rem]">
                        {r.payout?.solanaSignature ? (
                          <a href={explorerTxUrl(r.payout.solanaSignature)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[var(--eq-primary)]">On-chain {shortAddress(r.payout.solanaSignature, 4)} <ExternalLink size={11} /></a>
                        ) : r.payout ? (
                          <span title="Recorded by the organizer; not independently verified">Manual · ref {r.payout.reference}</span>
                        ) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {(equb.description || equb.rules) && (
            <div className="card">
              <div className="card-header"><h2 className="card-title">About & rules</h2></div>
              <div className="card-body space-y-3 text-[0.8125rem]">
                {equb.description && <p className="m-0">{equb.description}</p>}
                {equb.rules && <p className="m-0 whitespace-pre-line text-[var(--eq-text)]">{equb.rules}</p>}
                <p className="m-0 text-[0.75rem] text-[var(--eq-muted)]">Grace period: {equb.graceDays} day(s). {isSolana ? "Financial rules are enforced by the Solana program and cannot be changed after start." : "Financial rules are locked by the app after start."}</p>
              </div>
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div className="card">
            <div className="card-header"><h2 className="card-title">Insights</h2><Badge>Calculated</Badge></div>
            <div className="card-body"><InsightList insights={d.insights} /></div>
          </div>
          <AiSummaryCard scope={{ kind: "equb", equbId: equb.id }} />
          {access.isOrganizer && equb.status === "open" && <InviteCard code={equb.inviteCode} />}
          {isSolana && (
            <div className="card">
              <div className="card-header"><h2 className="card-title inline-flex items-center gap-1.5"><Link2 size={15} /> On-chain</h2><Badge tone="gold">{publicSolanaConfig.cluster}</Badge></div>
              <div className="card-body space-y-2 text-[0.75rem]">
                {equb.solanaAddress ? (
                  <>
                    <p className="m-0"><span className="text-[var(--eq-muted)]">Equb account (PDA): </span><a href={explorerAddressUrl(equb.solanaAddress)} target="_blank" rel="noreferrer" className="font-mono text-[var(--eq-primary)]">{shortAddress(equb.solanaAddress, 6)}</a></p>
                    <p className="m-0"><span className="text-[var(--eq-muted)]">Program: </span><a href={explorerAddressUrl(publicSolanaConfig.programId)} target="_blank" rel="noreferrer" className="font-mono text-[var(--eq-primary)]">{shortAddress(publicSolanaConfig.programId, 6)}</a></p>
                    <p className="m-0"><span className="text-[var(--eq-muted)]">Token mint: </span><a href={explorerAddressUrl(equb.solanaMint!)} target="_blank" rel="noreferrer" className="font-mono text-[var(--eq-primary)]">{shortAddress(equb.solanaMint!, 6)}</a> (EQUSD demo)</p>
                    {solanaEqub && <SolanaEqubActions mode="sync" equb={solanaEqub} verifiedWallet={wallet?.address ?? ""} />}
                  </>
                ) : <p className="m-0 text-[var(--eq-muted)]">Not created on-chain yet.</p>}
                <p className="m-0 pt-1 text-[0.6875rem] text-[var(--eq-muted)]">The chain is the source of truth for this Equb. This page mirrors confirmed on-chain state.</p>
              </div>
            </div>
          )}
          <div className="card">
            <div className="card-header"><h2 className="card-title">Members</h2></div>
            <ul className="m-0 list-none divide-y divide-[var(--eq-border)] p-0">
              {activeMembers.map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-2 px-5 py-2.5 text-[0.8125rem]">
                  <span className="min-w-0 truncate">
                    <span className="mr-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-[var(--eq-primary-soft)] text-[0.6875rem] font-semibold text-[var(--eq-primary)]">{m.payoutPosition}</span>
                    {m.user.fullName}
                    {m.userId === equb.organizerId && <span className="ml-1 text-[0.6875rem] text-[var(--eq-muted)]">· organizer</span>}
                  </span>
                  {isSolana && (m.walletAddress ?? walletOf(m.userId)) && <span className="font-mono text-[0.6875rem] text-[var(--eq-muted)]">{shortAddress((m.walletAddress ?? walletOf(m.userId))!)}</span>}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </>
  );
}
