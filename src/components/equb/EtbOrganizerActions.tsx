"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Play } from "lucide-react";
import { recordManualPayoutAction, startEqubAction } from "@/app/(app)/equbs/actions";

type Props = { mode: "start"; equbId: string } | { mode: "payout"; equbId: string; roundNumber: number };

/** Organizer actions for ETB Equbs: start, and record a manual (unverified) ETB payout. */
export default function EtbOrganizerActions(props: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [reference, setReference] = useState("");
  const [confirm, setConfirm] = useState(false);

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (!r.ok) setError(r.error ?? "Failed");
      else router.refresh();
    });

  if (props.mode === "start") {
    return (
      <div className="space-y-2">
        <button type="button" className="btn btn-primary" disabled={pending} onClick={() => run(() => startEqubAction(props.equbId))}>
          <Play size={14} /> {pending ? "Starting…" : "Start Equb"}
        </button>
        <p className="help m-0">Starting locks the payout order and generates every round&apos;s contribution schedule.</p>
        {error && <p role="alert" className="field-error m-0">{error}</p>}
      </div>
    );
  }

  return (
    <form
      className="space-y-3 rounded-lg border border-[var(--eq-border)] p-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => recordManualPayoutAction(props.equbId, props.roundNumber, reference));
      }}
    >
      <p className="m-0 text-[0.8125rem] font-medium text-[var(--eq-heading)]">Record ETB payout for round {props.roundNumber}</p>
      <p className="m-0 text-[0.75rem] text-[var(--eq-muted)]">
        Automated ETB payouts are not enabled in this prototype. Transfer the pot yourself (bank or telebirr), then record the
        transfer reference. Members will see it as an organizer-recorded payout, not a verified transfer.
      </p>
      <div>
        <label className="label" htmlFor="ref">Transfer reference</label>
        <input id="ref" className="input" value={reference} onChange={(e) => setReference(e.target.value)} minLength={3} maxLength={120} required />
      </div>
      <label className="flex items-start gap-2 text-[0.75rem]">
        <input type="checkbox" className="mt-0.5 accent-[var(--eq-primary)]" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} />
        I confirm I transferred the full pot to the scheduled recipient.
      </label>
      <button type="submit" className="btn btn-primary" disabled={pending || !confirm || reference.trim().length < 3}>
        {pending ? "Recording…" : "Record payout & advance round"}
      </button>
      {error && <p role="alert" className="field-error m-0">{error}</p>}
    </form>
  );
}
