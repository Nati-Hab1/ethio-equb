"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";

/** Normalises the code and opens the invite preview, where terms are reviewed before joining. */
export default function JoinCodeForm() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="card"
      onSubmit={(e) => {
        e.preventDefault();
        const c = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
        if (!/^[A-Z0-9]{8}$/.test(c)) return setError("Invite codes are 8 letters/numbers, e.g. K7M2QX9P.");
        router.push(`/join/${c}`);
      }}
    >
      <div className="card-body space-y-3">
        <div>
          <label className="label" htmlFor="code">Invite code</label>
          <input
            id="code"
            className="input text-center font-mono text-[1.125rem] tracking-[0.3em] uppercase"
            value={code}
            onChange={(e) => {
              setCode(e.target.value);
              setError(null);
            }}
            maxLength={12}
            autoComplete="off"
            placeholder="K7M2QX9P"
            aria-invalid={!!error}
            aria-describedby={error ? "code-error" : undefined}
          />
          {error && <p id="code-error" className="field-error">{error}</p>}
        </div>
        <button type="submit" className="btn btn-primary w-full">
          Review Equb <ArrowRight size={15} />
        </button>
        <p className="help m-0 text-center">You will see the contribution, payout order and rules before joining.</p>
      </div>
    </form>
  );
}
