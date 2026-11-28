"use client";

import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";

/** Organizer-only: share code or link. Codes are random 8-char CSPRNG strings. */
export default function InviteCard({ code }: { code: string }) {
  const [origin, setOrigin] = useState("");
  const [copied, setCopied] = useState<"code" | "link" | null>(null);
  useEffect(() => setOrigin(window.location.origin), []);
  const link = `${origin}/join/${code}`;
  const copy = async (what: "code" | "link") => {
    await navigator.clipboard.writeText(what === "code" ? code : link);
    setCopied(what);
    setTimeout(() => setCopied(null), 1500);
  };
  return (
    <div className="card">
      <div className="card-header"><h2 className="card-title">Invite members</h2></div>
      <div className="card-body space-y-3">
        <div className="flex items-center justify-between rounded-lg bg-[var(--eq-gold-soft)] px-4 py-3">
          <span className="font-mono text-[1.25rem] font-semibold tracking-[0.25em] text-[var(--eq-heading)]" data-testid="invite-code">{code}</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => copy("code")} aria-label="Copy invite code">
            {copied === "code" ? <Check size={14} /> : <Copy size={14} />}
          </button>
        </div>
        <button type="button" className="btn btn-outline w-full" onClick={() => copy("link")}>
          {copied === "link" ? <Check size={14} /> : <Copy size={14} />} {copied === "link" ? "Link copied" : "Copy invite link"}
        </button>
        <p className="help m-0">Members review the terms before joining. Only people with the code can see this Equb.</p>
      </div>
    </div>
  );
}
