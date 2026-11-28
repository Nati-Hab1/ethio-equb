"use client";

import { useState } from "react";
import { ExternalLink } from "lucide-react";

/** Asks the server to create the Chapa checkout, then redirects to Chapa's hosted page. */
export default function ChapaCheckoutButton({ contributionId }: { contributionId: string }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="space-y-2">
      <button
        type="button"
        className="btn btn-primary w-full"
        disabled={loading}
        onClick={async () => {
          setLoading(true);
          setError(null);
          try {
            const res = await fetch("/api/payments/chapa/initialize", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ contributionId }),
            });
            const json = await res.json();
            if (!res.ok) throw new Error(json.error ?? "Could not start checkout");
            window.location.assign(json.checkoutUrl);
          } catch (e) {
            setError((e as Error).message);
            setLoading(false);
          }
        }}
      >
        {loading ? "Opening Chapa…" : <>Continue to Chapa <ExternalLink size={14} /></>}
      </button>
      {error && <p role="alert" className="field-error m-0">{error}</p>}
    </div>
  );
}
