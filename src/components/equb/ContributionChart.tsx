"use client";

import { useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CURRENCY_DECIMALS, type Currency } from "@/lib/equb/money";

type Row = { label: string; ETB: string; EQUSD: string };

/**
 * One currency at a time (tabs) so ETB and EQUSD are never plotted on a shared
 * axis or visually summed. Values arrive as minor-unit strings; conversion to
 * a float happens ONLY here for chart geometry, never for accounting.
 */
export default function ContributionChart({ data }: { data: Row[] }) {
  const [currency, setCurrency] = useState<Currency>("ETB");
  const scale = 10 ** CURRENCY_DECIMALS[currency];
  const series = data.map((d) => ({ label: d.label, value: Number(d[currency]) / scale }));
  const empty = series.every((s) => s.value === 0);

  return (
    <div>
      <div role="tablist" aria-label="Currency" className="mb-3 inline-flex rounded-md border border-[var(--eq-border)] p-0.5">
        {(["ETB", "EQUSD"] as const).map((c) => (
          <button
            key={c}
            role="tab"
            aria-selected={currency === c}
            type="button"
            onClick={() => setCurrency(c)}
            className={`cursor-pointer rounded border-0 px-3 py-1 text-[0.75rem] font-medium ${
              currency === c ? "bg-[var(--eq-primary)] text-white" : "bg-transparent text-[var(--eq-muted)]"
            }`}
          >
            {c}
          </button>
        ))}
      </div>
      <div className="h-[12.5rem]">
        {empty ? (
          <div className="flex h-full items-center justify-center text-[0.8125rem] text-[var(--eq-muted)]">
            No verified {currency} contributions in the last 6 months.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={series} margin={{ top: 4, right: 4, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#ece9e2" />
              <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} />
              <YAxis tickLine={false} axisLine={false} fontSize={11} />
              <Tooltip
                formatter={(v) => [`${Number(v).toLocaleString()} ${currency}`, "Contributed"]}
                cursor={{ fill: "rgba(11,110,79,0.06)" }}
              />
              <Bar dataKey="value" fill={currency === "ETB" ? "#0b6e4f" : "#c9952b"} radius={[4, 4, 0, 0]} maxBarSize={28} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
