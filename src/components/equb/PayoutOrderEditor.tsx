"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp } from "lucide-react";
import { setPayoutOrderAction } from "@/app/(app)/equbs/actions";
import { useEqubProgram } from "@/components/wallet/useEqubProgram";

type Member = { id: string; name: string; wallet: string | null };
type SolanaEqub = { id: string; solanaAddress: string; mint: string; currentRound: number } | null;

/**
 * Organizer reorders seats before start. ETB: server action. Solana: the
 * organizer's wallet signs `set_payout_order`; the server then syncs from chain.
 */
export default function PayoutOrderEditor({
  equbId,
  editable,
  model,
  members,
  solanaEqub,
  verifiedWallet,
}: {
  equbId: string;
  editable: boolean;
  model: "chapa_etb" | "solana_spl";
  members: Member[];
  solanaEqub: SolanaEqub;
  verifiedWallet: string | null;
}) {
  const router = useRouter();
  const [order, setOrder] = useState(members);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const program = useEqubProgram(verifiedWallet);
  const dirty = order.some((m, i) => m.id !== members[i]?.id);

  const move = (i: number, dir: -1 | 1) =>
    setOrder((o) => {
      const n = [...o];
      [n[i], n[i + dir]] = [n[i + dir], n[i]];
      return n;
    });

  const save = () =>
    start(async () => {
      setMsg(null);
      try {
        if (model === "chapa_etb") {
          const r = await setPayoutOrderAction(equbId, order.map((m) => m.id));
          if (!r.ok) throw new Error(r.error);
        } else {
          if (!solanaEqub) throw new Error("Equb is not on-chain yet");
          await program.setPayoutOrder(solanaEqub, order.map((m) => m.wallet ?? ""));
        }
        setMsg({ tone: "ok", text: "Payout order saved." });
        router.refresh();
      } catch (e) {
        setMsg({ tone: "err", text: (e as Error).message });
      }
    });

  return (
    <div>
      <ol className="m-0 list-none space-y-1.5 p-0">
        {order.map((m, i) => (
          <li key={m.id} className="flex items-center justify-between rounded-lg border border-[var(--eq-border)] px-3 py-2 text-[0.8125rem]">
            <span>
              <span className="mr-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-[var(--eq-primary-soft)] text-[0.6875rem] font-semibold text-[var(--eq-primary)]">{i + 1}</span>
              {m.name} <span className="text-[var(--eq-muted)]">— paid in round {i + 1}</span>
            </span>
            {editable && (
              <span className="flex gap-1">
                <button type="button" className="btn btn-ghost btn-sm" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move ${m.name} earlier`}><ArrowUp size={13} /></button>
                <button type="button" className="btn btn-ghost btn-sm" disabled={i === order.length - 1} onClick={() => move(i, 1)} aria-label={`Move ${m.name} later`}><ArrowDown size={13} /></button>
              </span>
            )}
          </li>
        ))}
      </ol>
      {editable && dirty && (
        <button type="button" className="btn btn-outline mt-3" onClick={save} disabled={pending}>
          {pending ? "Saving…" : model === "solana_spl" ? "Save order on-chain" : "Save payout order"}
        </button>
      )}
      {msg && <p role="status" className={msg.tone === "ok" ? "help" : "field-error"}>{msg.text}</p>}
    </div>
  );
}
