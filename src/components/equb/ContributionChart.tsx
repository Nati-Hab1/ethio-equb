"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CURRENCY_DECIMALS } from "@/lib/equb/money";

type Row = { label: string; EQUSD: string };

/**
 * Verified on-chain contributions per month. Values arrive as minor-unit
 * strings; conversion to a float happens ONLY here for chart geometry, never
 * for accounting.
 */
export default function ContributionChart({ data }: { data: Row[] }) {
  const scale = 10 ** CURRENCY_DECIMALS.EQUSD;
  const series = data.map((d) => ({ label: d.label, value: Number(d.EQUSD) / scale }));
  const empty = series.every((s) => s.value === 0);

  return (
    <div className="h-[12.5rem]">
      {empty ? (
        <div className="flex h-full items-center justify-center text-[0.8125rem] text-[var(--eq-muted)]">
          No verified contributions in the last 6 months.
        </div>
      ) : (
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={series} margin={{ top: 4, right: 4, left: -12, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#ece9e2" />
            <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} />
            <YAxis tickLine={false} axisLine={false} fontSize={11} />
            <Tooltip formatter={(v) => [`${Number(v).toLocaleString()} EQUSD`, "Contributed"]} cursor={{ fill: "rgba(11,110,79,0.06)" }} />
            <Bar dataKey="value" fill="#0b6e4f" radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}
