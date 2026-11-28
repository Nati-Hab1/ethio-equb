"use client";

import { useActionState, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Check, Coins, Wallet } from "lucide-react";
import { createEqubAction, type CreateEqubState } from "@/app/(app)/equbs/actions";
import { formatMoney, parseAmount, potPerRound, type Currency } from "@/lib/equb/money";
import { buildSchedule, FREQUENCY_LABEL, type Frequency } from "@/lib/equb/schedule";
import { formatDate } from "@/lib/format";

const STEPS = ["Group details", "Contributions", "Review & create"] as const;

type Props = { hasVerifiedWallet: boolean; solanaReady: boolean; chapaReady: boolean };

export default function CreateEqubForm({ hasVerifiedWallet, solanaReady, chapaReady }: Props) {
  const [state, formAction, pending] = useActionState<CreateEqubState, FormData>(createEqubAction, {});
  const [step, setStep] = useState(0);
  const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  const [v, setV] = useState({
    name: "",
    description: "",
    rules: "Contributions are due by the end of each round. Payout order is fixed before the Equb starts.",
    paymentModel: (solanaReady ? "solana_spl" : "chapa_etb") as "solana_spl" | "chapa_etb",
    contributionAmount: "",
    frequency: "monthly" as Frequency,
    maxMembers: "4",
    graceDays: "2",
    startDate: tomorrow,
  });
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setV((s) => ({ ...s, [k]: e.target.value }));

  const currency: Currency = v.paymentModel === "chapa_etb" ? "ETB" : "EQUSD";
  const calc = useMemo(() => {
    const n = Number(v.maxMembers);
    let amount: bigint | null = null;
    try {
      amount = v.contributionAmount ? parseAmount(v.contributionAmount, currency) : null;
    } catch {
      amount = null;
    }
    if (!amount || !Number.isInteger(n) || n < 2 || n > 20 || !v.startDate) return null;
    const schedule = buildSchedule(new Date(`${v.startDate}T09:00:00+03:00`), v.frequency, n);
    return { amount, n, pot: potPerRound(amount, n), schedule };
  }, [v.contributionAmount, v.maxMembers, v.frequency, v.startDate, currency]);

  const fe = state.fieldErrors ?? {};
  const err = (k: string) => fe[k]?.[0];
  const step0Valid = v.name.trim().length >= 3;
  const step1Valid = !!calc && (v.paymentModel === "chapa_etb" || hasVerifiedWallet);

  return (
    <form action={formAction} className="card" noValidate>
      {/* Hidden inputs carry all values so the final submit posts everything. */}
      {Object.entries(v).map(([k, val]) => (
        <input key={k} type="hidden" name={k} value={val} />
      ))}

      <div className="card-header">
        <ol className="m-0 flex list-none flex-wrap gap-2 p-0 text-[0.75rem]" aria-label="Progress">
          {STEPS.map((s, i) => (
            <li
              key={s}
              aria-current={i === step ? "step" : undefined}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 ${
                i === step ? "bg-[var(--eq-primary)] text-white" : i < step ? "bg-[var(--eq-primary-soft)] text-[var(--eq-primary)]" : "bg-[#eeece6] text-[var(--eq-muted)]"
              }`}
            >
              {i < step ? <Check size={12} /> : <span className="tabular">{i + 1}</span>} {s}
            </li>
          ))}
        </ol>
      </div>

      <div className="card-body space-y-5">
        {state.error && (
          <div role="alert" className="rounded-lg border border-[#f1c4ba] bg-[var(--eq-danger-soft)] px-4 py-3 text-[0.8125rem] text-[var(--eq-danger)]">
            {state.error}
            {Object.keys(fe).length > 0 && (
              <ul className="mt-1 mb-0 pl-4">
                {Object.entries(fe).map(([k, msgs]) => (
                  <li key={k}>{msgs[0]}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        {step === 0 && (
          <>
            <div>
              <label className="label" htmlFor="name">Equb name</label>
              <input id="name" className="input" value={v.name} onChange={set("name")} maxLength={80} placeholder="e.g. Bole Colleagues Monthly Equb" aria-invalid={!!err("name")} required />
              {err("name") && <p className="field-error">{err("name")}</p>}
            </div>
            <div>
              <label className="label" htmlFor="description">Description <span className="font-normal text-[var(--eq-muted)]">(optional)</span></label>
              <textarea id="description" className="input min-h-[5rem]" value={v.description} onChange={set("description")} maxLength={500} placeholder="Who is this group for and what are you saving towards?" />
            </div>
            <div>
              <label className="label" htmlFor="rules">Group rules</label>
              <textarea id="rules" className="input min-h-[6.25rem]" value={v.rules} onChange={set("rules")} maxLength={2000} />
              <p className="help">Shown to everyone before they join. Financial rules (amount, members, order) are enforced by the app, and on-chain for Solana Equbs.</p>
            </div>
          </>
        )}

        {step === 1 && (
          <>
            <fieldset className="m-0 border-0 p-0">
              <legend className="label">Payment method (one currency per Equb)</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  { id: "solana_spl", icon: Wallet, title: "Solana escrow (EQUSD)", text: "Contributions held by the Equb program on Solana devnet. Payouts released on-chain. Needs a verified wallet.", ok: solanaReady },
                  { id: "chapa_etb", icon: Coins, title: "Ethiopian Birr via Chapa", text: "Pay with telebirr, CBE Birr or card through Chapa. Verified off-chain ledger; payouts recorded by the organizer.", ok: chapaReady },
                ].map((o) => (
                  <label
                    key={o.id}
                    className={`flex cursor-pointer gap-3 rounded-lg border p-4 ${v.paymentModel === o.id ? "border-[var(--eq-primary)] bg-[var(--eq-primary-soft)]" : "border-[var(--eq-border)]"} ${!o.ok ? "opacity-60" : ""}`}
                  >
                    <input type="radio" name="paymentModelChoice" value={o.id} checked={v.paymentModel === o.id} disabled={!o.ok} onChange={() => setV((s) => ({ ...s, paymentModel: o.id as typeof s.paymentModel }))} className="mt-1 accent-[var(--eq-primary)]" />
                    <span>
                      <span className="flex items-center gap-1.5 font-medium text-[var(--eq-heading)]">
                        <o.icon size={15} aria-hidden /> {o.title}
                      </span>
                      <span className="mt-1 block text-[0.75rem] text-[var(--eq-muted)]">{o.text}</span>
                      {!o.ok && <span className="mt-1 block text-[0.75rem] text-[var(--eq-warning)]">Not configured on this server.</span>}
                    </span>
                  </label>
                ))}
              </div>
              {v.paymentModel === "solana_spl" && !hasVerifiedWallet && (
                <p className="field-error">
                  Verify a Solana wallet first in <Link href="/settings#wallet">Settings</Link>. Your wallet will create the on-chain Equb.
                </p>
              )}
            </fieldset>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="amount">Contribution per member ({currency})</label>
                <input id="amount" className="input tabular" inputMode="decimal" value={v.contributionAmount} onChange={set("contributionAmount")} placeholder={currency === "ETB" ? "1000" : "25"} aria-invalid={!!err("contributionAmount")} aria-describedby="amount-help" />
                <p id="amount-help" className="help">{currency === "ETB" ? "Between 10 and 10,000,000 ETB." : "EQUSD is a devnet demo token with no real value."}</p>
                {err("contributionAmount") && <p className="field-error">{err("contributionAmount")}</p>}
              </div>
              <div>
                <label className="label" htmlFor="frequency">Frequency</label>
                <select id="frequency" className="input" value={v.frequency} onChange={set("frequency")}>
                  {(Object.keys(FREQUENCY_LABEL) as Frequency[]).map((f) => (
                    <option key={f} value={f}>{FREQUENCY_LABEL[f]}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="maxMembers">Number of members (= rounds)</label>
                <input id="maxMembers" type="number" min={2} max={20} className="input tabular" value={v.maxMembers} onChange={set("maxMembers")} aria-invalid={!!err("maxMembers")} />
                {err("maxMembers") && <p className="field-error">{err("maxMembers")}</p>}
              </div>
              <div>
                <label className="label" htmlFor="graceDays">Grace period for late payments (days)</label>
                <input id="graceDays" type="number" min={0} max={14} className="input tabular" value={v.graceDays} onChange={set("graceDays")} />
              </div>
              <div>
                <label className="label" htmlFor="startDate">Planned start date</label>
                <input id="startDate" type="date" min={tomorrow} className="input" value={v.startDate} onChange={set("startDate")} />
                <p className="help">Rounds start when the organizer starts the Equb (or on this date if later).</p>
              </div>
            </div>
          </>
        )}

        {step === 2 && calc && (
          <>
            <dl className="m-0 grid grid-cols-2 gap-4 sm:grid-cols-4">
              {[
                ["Each member pays", formatMoney(calc.amount, currency)],
                ["Pot per round", formatMoney(calc.pot, currency)],
                ["Rounds", `${calc.n} (one payout each)`],
                ["Estimated duration", `${FREQUENCY_LABEL[v.frequency].toLowerCase()}, ${formatDate(calc.schedule[0].startDate)} – ${formatDate(calc.schedule[calc.n - 1].dueDate)}`],
              ].map(([k, val]) => (
                <div key={k} className="rounded-lg bg-[#faf9f6] p-3">
                  <dt className="text-[0.6875rem] tracking-wide text-[var(--eq-muted)] uppercase">{k}</dt>
                  <dd className="m-0 mt-1 font-medium text-[var(--eq-heading)] tabular">{val}</dd>
                </div>
              ))}
            </dl>
            <div>
              <p className="label">Estimated payout dates</p>
              <div className="overflow-x-auto rounded-lg border border-[var(--eq-border)]">
                <table className="table">
                  <thead>
                    <tr><th>Round</th><th>Contributions due</th><th>Payout to</th><th>Amount</th></tr>
                  </thead>
                  <tbody>
                    {calc.schedule.map((r) => (
                      <tr key={r.roundNumber}>
                        <td>{r.roundNumber}</td>
                        <td>{formatDate(r.dueDate)}</td>
                        <td className="text-[var(--eq-muted)]">Member at position {r.roundNumber}</td>
                        <td className="tabular">{formatMoney(calc.pot, currency)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="help">Payout order follows join order by default. You can finalise it after members join, before starting. It is locked once the Equb starts.</p>
            </div>
            <div className="rounded-lg border border-[var(--eq-border)] p-4 text-[0.8125rem]">
              <p className="m-0 font-medium text-[var(--eq-heading)]">{v.name}</p>
              <p className="mt-1 mb-0 text-[var(--eq-muted)]">{v.paymentModel === "solana_spl" ? "Solana escrow · EQUSD (devnet)" : "Chapa · ETB"} · grace {v.graceDays} day(s)</p>
              {v.paymentModel === "solana_spl" && (
                <p className="mt-2 mb-0 text-[0.75rem] text-[var(--eq-muted)]">After creating, you will sign one transaction to create the Equb account and its escrow vault on Solana devnet.</p>
              )}
            </div>
          </>
        )}
      </div>

      <div className="flex items-center justify-between border-t border-[var(--eq-border)] px-5 py-4">
        <button type="button" className="btn btn-outline" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0 || pending}>
          <ArrowLeft size={15} /> Back
        </button>
        {/* Distinct keys: reusing one DOM button whose type flips to "submit" mid-click would submit the form and skip review. */}
        {step < 2 ? (
          <button key="next" type="button" className="btn btn-primary" onClick={() => setStep((s) => s + 1)} disabled={(step === 0 && !step0Valid) || (step === 1 && !step1Valid)}>
            Continue <ArrowRight size={15} />
          </button>
        ) : (
          <button key="submit" type="submit" className="btn btn-primary" disabled={pending}>
            {pending ? "Creating…" : "Create Equb"}
          </button>
        )}
      </div>
    </form>
  );
}
