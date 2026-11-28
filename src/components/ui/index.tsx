/**
 * Small presentational primitives shared across pages (server-safe, no hooks).
 */
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import { formatMoney, type Currency } from "@/lib/equb/money";
import type { Insight } from "@/lib/equb/insights";

type Tone = "neutral" | "success" | "warning" | "danger" | "info" | "gold";

const toneClass: Record<Tone, string> = {
  neutral: "bg-[#eeece6] text-[var(--eq-text)]",
  success: "bg-[var(--eq-success-soft)] text-[var(--eq-success)]",
  warning: "bg-[var(--eq-warning-soft)] text-[var(--eq-warning)]",
  danger: "bg-[var(--eq-danger-soft)] text-[var(--eq-danger)]",
  info: "bg-[var(--eq-info-soft)] text-[var(--eq-info)]",
  gold: "bg-[var(--eq-gold-soft)] text-[#8a6416]",
};

export function Badge({ tone = "neutral", children }: { tone?: Tone; children: React.ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[0.6875rem] font-medium whitespace-nowrap ${toneClass[tone]}`}>
      {children}
    </span>
  );
}

/** Maps every domain status to a label + tone, so status text is consistent app-wide. */
const STATUS: Record<string, { label: string; tone: Tone }> = {
  pending_chain: { label: "Awaiting on-chain setup", tone: "warning" },
  open: { label: "Open for members", tone: "info" },
  active: { label: "Active", tone: "success" },
  completed: { label: "Completed", tone: "neutral" },
  cancelled: { label: "Cancelled", tone: "danger" },
  upcoming: { label: "Upcoming", tone: "neutral" },
  collecting: { label: "Collecting", tone: "info" },
  payout_ready: { label: "Payout ready", tone: "gold" },
  paid_out: { label: "Paid out", tone: "success" },
  refunded: { label: "Refunded", tone: "neutral" },
  unpaid: { label: "Unpaid", tone: "warning" },
  overdue: { label: "Overdue", tone: "danger" },
  processing: { label: "Processing", tone: "info" },
  paid: { label: "Paid", tone: "success" },
  pending: { label: "Pending", tone: "info" },
  success: { label: "Verified", tone: "success" },
  failed: { label: "Failed", tone: "danger" },
  duplicate: { label: "Duplicate — refund needed", tone: "danger" },
};

export function StatusBadge({ status }: { status: string }) {
  const s = STATUS[status] ?? { label: status, tone: "neutral" as Tone };
  return <Badge tone={s.tone}>{s.label}</Badge>;
}

export function Money({ amount, currency, className = "" }: { amount: bigint; currency: Currency; className?: string }) {
  return <span className={`tabular whitespace-nowrap ${className}`}>{formatMoney(amount, currency)}</span>;
}

export function DemoBadge() {
  return (
    <Badge tone="gold">
      <span title="Created by the seed script for exploration. Not real financial activity.">Demo data</span>
    </Badge>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon: LucideIcon;
}) {
  return (
    <div className="card">
      <div className="card-body flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="m-0 text-[0.75rem] font-medium tracking-wide text-[var(--eq-muted)] uppercase">{label}</p>
          <div className="mt-2 text-[1.375rem] font-semibold text-[var(--eq-heading)] tabular">{value}</div>
          {hint && <div className="mt-1 text-[0.75rem] text-[var(--eq-muted)]">{hint}</div>}
        </div>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--eq-primary-soft)] text-[var(--eq-primary)]">
          <Icon size={19} aria-hidden />
        </span>
      </div>
    </div>
  );
}

export function ProgressBar({ value, max, label }: { value: number; max: number; label: string }) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0;
  return (
    <div>
      <div className="mb-1.5 flex justify-between text-[0.75rem] text-[var(--eq-muted)]">
        <span>{label}</span>
        <span className="tabular">
          {value}/{max}
        </span>
      </div>
      <div className="progress" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={max} aria-label={label}>
        <span style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  text,
  action,
}: {
  icon: LucideIcon;
  title: string;
  text: string;
  action?: { href: string; label: string };
}) {
  return (
    <div className="flex flex-col items-center px-6 py-10 text-center">
      <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--eq-primary-soft)] text-[var(--eq-primary)]">
        <Icon size={22} aria-hidden />
      </span>
      <p className="m-0 font-medium text-[var(--eq-heading)]">{title}</p>
      <p className="mt-1 mb-0 max-w-sm text-[0.8125rem] text-[var(--eq-muted)]">{text}</p>
      {action && (
        <Link href={action.href} className="btn btn-primary mt-4">
          {action.label}
        </Link>
      )}
    </div>
  );
}

const insightIcon = { info: Info, success: CheckCircle2, warning: AlertTriangle, danger: XCircle };
const insightColor = {
  info: "text-[var(--eq-info)]",
  success: "text-[var(--eq-success)]",
  warning: "text-[var(--eq-warning)]",
  danger: "text-[var(--eq-danger)]",
};

export function InsightList({ insights }: { insights: Insight[] }) {
  if (insights.length === 0) return <p className="m-0 text-[0.8125rem] text-[var(--eq-muted)]">Nothing to report yet.</p>;
  return (
    <ul className="m-0 list-none space-y-2.5 p-0">
      {insights.map((i, idx) => {
        const Icon = insightIcon[i.tone];
        return (
          <li key={idx} className="flex gap-2.5 text-[0.8125rem] leading-relaxed text-[var(--eq-text)]">
            <Icon size={16} className={`mt-0.5 shrink-0 ${insightColor[i.tone]}`} aria-hidden />
            <span>{i.text}</span>
          </li>
        );
      })}
    </ul>
  );
}

export function Alert({ tone = "info", children }: { tone?: "info" | "warning" | "danger" | "success"; children: React.ReactNode }) {
  const Icon = insightIcon[tone];
  const bg = {
    info: "bg-[var(--eq-info-soft)] border-[#c8dcea]",
    warning: "bg-[var(--eq-warning-soft)] border-[#efd9ad]",
    danger: "bg-[var(--eq-danger-soft)] border-[#f1c4ba]",
    success: "bg-[var(--eq-success-soft)] border-[#bfdccf]",
  }[tone];
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={`flex gap-2.5 rounded-lg border px-4 py-3 text-[0.8125rem] leading-relaxed ${bg}`}>
      <Icon size={16} className={`mt-0.5 shrink-0 ${insightColor[tone]}`} aria-hidden />
      <div className="min-w-0 text-[var(--eq-text)]">{children}</div>
    </div>
  );
}

export { formatDate } from "@/lib/format";
