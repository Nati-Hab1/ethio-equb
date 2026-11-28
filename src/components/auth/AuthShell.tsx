import AuthBrand from "./AuthBrand";

/** Two-column auth layout adapted from the Velzon auth pages. Clerk renders the form. */
export default function AuthShell({ children, title, subtitle }: { children: React.ReactNode; title: string; subtitle: string }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden flex-col justify-between overflow-hidden bg-[var(--eq-navy)] p-10 text-white lg:flex">
        <AuthBrand light />
        <div className="max-w-md">
          <p className="m-0 text-[0.75rem] tracking-[0.2em] text-[var(--eq-gold)] uppercase">ዕቁብ · Equb</p>
          <h1 className="mt-3 mb-4 text-[2.125rem] leading-tight font-semibold">Traditional savings. Modern trust.</h1>
          <p className="m-0 text-[0.875rem] leading-relaxed text-white/70">
            Save with your people the way Ethiopians always have, with contributions held in transparent Solana escrow or paid in Birr through Chapa.
          </p>
        </div>
        <p className="m-0 text-[0.75rem] text-white/50">Hackathon prototype · Solana devnet & Chapa test mode only</p>
        <div className="tibeb absolute right-0 bottom-0 left-0" aria-hidden />
      </div>
      <div className="flex flex-col items-center justify-center bg-[var(--eq-bg)] px-4 py-10">
        <div className="mb-6 text-center lg:hidden"><AuthBrand /></div>
        <h2 className="m-0 text-[1.25rem] font-semibold text-[var(--eq-heading)]">{title}</h2>
        <p className="mt-1 mb-6 text-[0.8125rem] text-[var(--eq-muted)]">{subtitle}</p>
        {children}
      </div>
    </div>
  );
}
