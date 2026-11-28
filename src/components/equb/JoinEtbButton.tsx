"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { joinEqubAction } from "@/app/(app)/equbs/actions";

export default function JoinEtbButton({ code }: { code: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [agreed, setAgreed] = useState(false);
  return (
    <div className="space-y-3">
      <label className="flex items-start gap-2 text-[0.8125rem]">
        <input type="checkbox" className="mt-0.5 accent-[var(--eq-primary)]" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
        I have read the contribution amount, payout order and rules.
      </label>
      <button
        type="button"
        className="btn btn-primary w-full"
        disabled={!agreed || pending}
        onClick={() =>
          start(async () => {
            const r = await joinEqubAction(code);
            if (r.ok) router.push(`/equbs/${r.data.equbId}?joined=1`);
            else setError(r.error);
          })
        }
      >
        {pending ? "Joining…" : "Join this Equb"}
      </button>
      {error && <p role="alert" className="field-error m-0">{error}</p>}
    </div>
  );
}
