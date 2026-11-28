export default function Footer() {
  return (
    <footer className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-[var(--eq-border)] px-6 py-4 text-[0.75rem] text-[var(--eq-muted)]">
      <p className="m-0">© {new Date().getFullYear()} Equb · Hackathon prototype — not a licensed financial service.</p>
      <p className="m-0">Devnet &amp; Chapa test mode only. No real funds.</p>
    </footer>
  );
}
