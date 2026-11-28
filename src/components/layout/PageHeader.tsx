import Link from "next/link";

type Crumb = { label: string; href?: string };

/** Page title + breadcrumbs + optional actions (Velzon page-title pattern). */
export default function PageHeader({
  title,
  subtitle,
  breadcrumbs = [],
  actions,
}: {
  title: string;
  subtitle?: React.ReactNode;
  breadcrumbs?: Crumb[];
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        {breadcrumbs.length > 0 && (
          <nav aria-label="Breadcrumb" className="mb-1 text-[0.75rem] text-[var(--eq-muted)]">
            <ol className="m-0 flex list-none flex-wrap items-center gap-1.5 p-0">
              {breadcrumbs.map((c, i) => (
                <li key={`${c.label}-${i}`} className="flex items-center gap-1.5">
                  {i > 0 && <span aria-hidden>/</span>}
                  {c.href ? (
                    <Link href={c.href} className="text-[var(--eq-muted)] no-underline hover:text-[var(--eq-primary)]">
                      {c.label}
                    </Link>
                  ) : (
                    <span aria-current="page">{c.label}</span>
                  )}
                </li>
              ))}
            </ol>
          </nav>
        )}
        <h1 className="m-0 truncate text-[1.375rem] font-semibold tracking-tight text-[var(--eq-heading)]">{title}</h1>
        {subtitle && <div className="mt-1 text-[0.8125rem] text-[var(--eq-muted)]">{subtitle}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
