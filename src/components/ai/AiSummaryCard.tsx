"use client";

import { useCallback, useEffect, useState } from "react";
import { Languages, RefreshCw, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui";

type Scope = { kind: "dashboard" } | { kind: "equb"; equbId: string };
type Result = { source: "ai" | "rule-based"; model?: string; text: string; facts: string[] };

/**
 * Summary card. Always labels its source: "AI · <model>" when Gemini wrote
 * the text, or "Rule-based" when the server fell back to deterministic text.
 */
export default function AiSummaryCard({ scope }: { scope: Scope }) {
  const [language, setLanguage] = useState<"en" | "am">("en");
  const [state, setState] = useState<{ loading: boolean; error?: string; result?: Result }>({ loading: true });
  const equbId = scope.kind === "equb" ? scope.equbId : undefined;

  const load = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: undefined }));
    try {
      const res = await fetch("/api/ai/summary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scope: equbId ? "equb" : "dashboard", equbId, language }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Could not load summary");
      setState({ loading: false, result: json });
    } catch (e) {
      setState({ loading: false, error: (e as Error).message });
    }
  }, [equbId, language]);

  useEffect(() => {
    load();
  }, [load]);

  const r = state.result;
  return (
    <div className="card" data-testid="ai-summary">
      <div className="card-header">
        <h2 className="card-title inline-flex items-center gap-2">
          <Sparkles size={16} className="text-[var(--eq-gold)]" aria-hidden /> Summary
        </h2>
        <div className="flex items-center gap-1">
          {r && (r.source === "ai" ? <Badge tone="gold">AI · {r.model}</Badge> : <Badge>Rule-based</Badge>)}
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setLanguage((l) => (l === "en" ? "am" : "en"))}
            aria-label={language === "en" ? "Switch summary to Amharic" : "Switch summary to English"}
            title="English / አማርኛ"
          >
            <Languages size={14} /> {language === "en" ? "አማ" : "EN"}
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={load} aria-label="Refresh summary" disabled={state.loading}>
            <RefreshCw size={14} className={state.loading ? "animate-spin" : ""} />
          </button>
        </div>
      </div>
      <div className="card-body text-[0.8125rem] leading-relaxed text-[var(--eq-text)]" aria-live="polite">
        {state.loading && !r && (
          <div className="space-y-2" aria-label="Loading summary">
            <div className="h-3 w-full animate-pulse rounded bg-[#eeece6]" />
            <div className="h-3 w-5/6 animate-pulse rounded bg-[#eeece6]" />
            <div className="h-3 w-2/3 animate-pulse rounded bg-[#eeece6]" />
          </div>
        )}
        {state.error && <p className="m-0 text-[var(--eq-danger)]">{state.error}</p>}
        {r && <p className="m-0 whitespace-pre-line">{r.text}</p>}
        {r && (
          <p className="mt-3 mb-0 text-[0.6875rem] text-[var(--eq-muted)]">
            {r.source === "ai"
              ? "Written by AI from facts the app calculated. Amounts and dates come from verified records."
              : "Generated from verified records without AI (no AI key configured or AI unavailable)."}
          </p>
        )}
      </div>
    </div>
  );
}
