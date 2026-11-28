"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";

/** Manual reconciliation: re-verifies a pending payment with Chapa. */
export default function CheckStatusButton({ txRef }: { txRef: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="flex flex-col items-center gap-1">
      <button
        type="button"
        className="btn btn-primary"
        disabled={loading}
        onClick={async () => {
          setLoading(true);
          const res = await fetch("/api/payments/chapa/verify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ txRef }) });
          const json = await res.json().catch(() => ({}));
          setLoading(false);
          if (!res.ok) setMsg(json.error ?? "Could not check status");
          else if (json.status === "pending") setMsg("Still pending at Chapa.");
          router.refresh();
        }}
      >
        <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Check status with Chapa
      </button>
      {msg && <p className="help m-0">{msg}</p>}
    </div>
  );
}
