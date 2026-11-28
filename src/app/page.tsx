import Link from "next/link";
import { auth } from "@clerk/nextjs/server";
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Coins,
  Landmark,
  Lock,
  Smartphone,
  Users,
  Wallet,
  XCircle,
} from "lucide-react";
import { EqubLogo } from "@/components/brand/EqubLogo";
import LandingFaq from "@/components/landing/LandingFaq";

/** Illustration of one Equb cycle (the example from the product brief, not usage data). */
function RotationDiagram() {
  const names = ["Abebe", "Tigist", "Dawit", "Hana", "Yonas"];
  return (
    <figure className="m-0">
      <svg viewBox="0 0 320 320" className="h-auto w-full max-w-[21.25rem]" role="img" aria-labelledby="rot-title rot-desc">
        <title id="rot-title">How an Equb rotates</title>
        <desc id="rot-desc">Five members each contribute 1,000 ETB per month. Each month one member receives 5,000 ETB until everyone has been paid once.</desc>
        <circle cx="160" cy="160" r="112" fill="none" stroke="rgba(255,255,255,0.18)" strokeDasharray="4 6" />
        <circle cx="160" cy="160" r="62" fill="rgba(255,255,255,0.06)" stroke="rgba(227,176,75,0.6)" />
        <text x="160" y="152" textAnchor="middle" fill="#e3b04b" fontSize="12" fontWeight="600">This month&apos;s pot</text>
        <text x="160" y="174" textAnchor="middle" fill="#fff" fontSize="18" fontWeight="600">5,000 ETB</text>
        {names.map((n, i) => {
          const a = (i / names.length) * Math.PI * 2 - Math.PI / 2;
          const x = 160 + Math.cos(a) * 112;
          const y = 160 + Math.sin(a) * 112;
          const gold = i === 0;
          return (
            <g key={n}>
              <line x1={160 + Math.cos(a) * 64} y1={160 + Math.sin(a) * 64} x2={160 + Math.cos(a) * 88} y2={160 + Math.sin(a) * 88} stroke={gold ? "#e3b04b" : "rgba(255,255,255,0.3)"} strokeWidth="1.5" markerEnd={gold ? undefined : undefined} />
              <circle cx={x} cy={y} r="24" fill={gold ? "#e3b04b" : "#0b6e4f"} stroke="rgba(255,255,255,0.35)" />
              <text x={x} y={y + 4} textAnchor="middle" fill={gold ? "#10202f" : "#fff"} fontSize="11" fontWeight="600">{n}</text>
              <text x={x} y={y + (y < 160 ? -32 : 40)} textAnchor="middle" fill="rgba(255,255,255,0.65)" fontSize="10">{gold ? "receives" : "+1,000"}</text>
            </g>
          );
        })}
      </svg>
      <figcaption className="mt-2 text-center text-[0.75rem] text-white/60">Example: 5 members × 1,000 ETB monthly. Month 1 goes to Abebe, month 2 to Tigist, and so on.</figcaption>
    </figure>
  );
}

export default async function LandingPage() {
  const { userId } = await auth();
  const signedIn = !!userId;
  return (
    <div className="min-h-screen bg-[var(--eq-bg)]">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[var(--eq-navy)]">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5">
          <Link href="/" className="no-underline" aria-label="Equb home"><EqubLogo light /></Link>
          <nav className="flex items-center gap-1 text-[0.8125rem] sm:gap-5" aria-label="Main">
            <a href="#how" className="hidden text-white/70 no-underline hover:text-white md:inline">How it works</a>
            <a href="#trust" className="hidden text-white/70 no-underline hover:text-white md:inline">Security</a>
            <a href="#faq" className="hidden text-white/70 no-underline hover:text-white md:inline">FAQ</a>
            {signedIn ? (
              <Link href="/dashboard" className="btn btn-primary">Open dashboard</Link>
            ) : (
              <>
                <Link href="/sign-in" className="btn btn-ghost !text-white/80 hover:!bg-white/10">Sign in</Link>
                <Link href="/sign-up" className="btn btn-primary">Get started</Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main>
        <section className="relative bg-[var(--eq-navy)] text-white">
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 pt-14 pb-16 md:grid-cols-2 md:pt-20 md:pb-24">
            <div>
              <p className="m-0 text-[0.75rem] font-medium tracking-[0.2em] text-[var(--eq-gold)] uppercase">ዕቁብ · Rotating savings, online</p>
              <h1 className="mt-4 mb-5 text-[2.375rem] leading-[1.1] font-semibold tracking-tight sm:text-[3rem]">Traditional savings.<br />Modern trust.</h1>
              <p className="m-0 max-w-lg text-[0.9375rem] leading-relaxed text-white/75">
                Save together, contribute securely, and build financial trust through Ethiopia&apos;s traditional Equb system, powered by Solana and AI.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href={signedIn ? "/equbs/new" : "/sign-up"} className="btn btn-primary !px-5 !py-3 text-[0.875rem]">Create an Equb <ArrowRight size={16} /></Link>
                <Link href={signedIn ? "/join" : "/sign-in?redirect_url=/join"} className="btn !border-white/30 !px-5 !py-3 text-[0.875rem] !text-white hover:!bg-white/10">Join with a code</Link>
              </div>
              <p className="mt-5 mb-0 text-[0.75rem] text-white/50">Hackathon prototype on Solana devnet and Chapa test mode. No real money moves.</p>
            </div>
            <div className="flex justify-center"><RotationDiagram /></div>
          </div>
          <div className="tibeb" aria-hidden />
        </section>

        <section id="how" className="mx-auto max-w-6xl px-4 py-16">
          <h2 className="m-0 text-[1.625rem] font-semibold tracking-tight text-[var(--eq-heading)]">How Equb works</h2>
          <p className="mt-2 mb-8 max-w-2xl text-[0.875rem] text-[var(--eq-muted)]">The same circle your family and coworkers already trust, with the bookkeeping, reminders and payouts handled for you.</p>
          <ol className="m-0 grid list-none gap-4 p-0 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { icon: Users, t: "Form the circle", d: "An organizer sets the amount, frequency and number of members. Members join with an invite code and see the rules first." },
              { icon: Lock, t: "Fix the order", d: "The payout order is agreed and locked before the first round, so nobody can change who gets paid when." },
              { icon: Coins, t: "Contribute each round", d: "Everyone pays the same amount, in Birr through Chapa or in tokens from a Solana wallet. Payments are verified before they count." },
              { icon: Landmark, t: "One member collects", d: "When every contribution is in, the full pot goes to that round's member. Repeat until everyone has been paid once." },
            ].map((s, i) => (
              <li key={s.t} className="card"><div className="card-body">
                <div className="mb-3 flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--eq-primary-soft)] text-[var(--eq-primary)]"><s.icon size={16} aria-hidden /></span>
                  <span className="text-[0.75rem] font-medium text-[var(--eq-muted)]">Step {i + 1}</span>
                </div>
                <h3 className="m-0 text-[0.9375rem] font-semibold text-[var(--eq-heading)]">{s.t}</h3>
                <p className="mt-1.5 mb-0 text-[0.8125rem] leading-relaxed text-[var(--eq-text)]">{s.d}</p>
              </div></li>
            ))}
          </ol>
        </section>

        <section className="border-y border-[var(--eq-border)] bg-white">
          <div className="mx-auto max-w-6xl px-4 py-16">
            <h2 className="m-0 text-[1.625rem] font-semibold tracking-tight text-[var(--eq-heading)]">Two ways to save</h2>
            <p className="mt-2 mb-8 max-w-2xl text-[0.875rem] text-[var(--eq-muted)]">Each Equb uses one currency. The two models offer different guarantees, and we say exactly which.</p>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-[var(--eq-border)] p-6">
                <div className="mb-3 flex items-center gap-2 text-[var(--eq-heading)]"><Wallet size={18} className="text-[var(--eq-gold)]" /><h3 className="m-0 text-[1rem] font-semibold">Solana escrow Equb</h3></div>
                <p className="mt-0 text-[0.8125rem] text-[var(--eq-text)]">Members contribute tokens from Phantom or Solflare into a vault controlled by the Equb program, not by any person.</p>
                <ul className="m-0 list-none space-y-1.5 p-0 text-[0.8125rem]">
                  {["Organizer cannot withdraw pooled funds", "Pot only goes to the scheduled member", "Payout only after every member has paid that round", "Every contribution and payout is public on Solana Explorer"].map((x) => <li key={x} className="flex gap-2"><CheckCircle2 size={15} className="mt-0.5 shrink-0 text-[var(--eq-success)]" />{x}</li>)}
                </ul>
              </div>
              <div className="rounded-xl border border-[var(--eq-border)] p-6">
                <div className="mb-3 flex items-center gap-2 text-[var(--eq-heading)]"><Smartphone size={18} className="text-[var(--eq-primary)]" /><h3 className="m-0 text-[1rem] font-semibold">Birr Equb via Chapa</h3></div>
                <p className="mt-0 text-[0.8125rem] text-[var(--eq-text)]">No crypto needed. Pay with telebirr, CBE Birr, M-Pesa or a card on Chapa&apos;s secure checkout.</p>
                <ul className="m-0 list-none space-y-1.5 p-0 text-[0.8125rem]">
                  {["Each payment is verified with Chapa before it counts", "Shared ledger every member can see", "Reminders before and after due dates"].map((x) => <li key={x} className="flex gap-2"><CheckCircle2 size={15} className="mt-0.5 shrink-0 text-[var(--eq-success)]" />{x}</li>)}
                  <li className="flex gap-2 text-[var(--eq-muted)]"><XCircle size={15} className="mt-0.5 shrink-0" />Funds are not held by the smart contract; payouts are recorded by the organizer</li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto grid max-w-6xl gap-10 px-4 py-16 md:grid-cols-2">
          <div>
            <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-[var(--eq-gold-soft)] px-3 py-1 text-[0.75rem] font-medium text-[#8a6416]"><Bot size={14} /> AI assistant</div>
            <h2 className="m-0 text-[1.625rem] font-semibold tracking-tight text-[var(--eq-heading)]">Ask in English or Amharic</h2>
            <p className="mt-3 text-[0.875rem] leading-relaxed text-[var(--eq-text)]">
              &ldquo;When is my next payment?&rdquo; &ldquo;Who still has to pay this round?&rdquo; &ldquo;የሚቀጥለው ክፍያዬ መቼ ነው?&rdquo; The assistant answers from your own verified records and explains blockchain terms in plain language.
            </p>
            <p className="m-0 text-[0.8125rem] text-[var(--eq-muted)]">It can read, never act: it cannot make payments, sign transactions or change anything, and it never scores people.</p>
          </div>
          <div id="trust">
            <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-[var(--eq-primary-soft)] px-3 py-1 text-[0.75rem] font-medium text-[var(--eq-primary)]"><Lock size={14} /> Security & transparency</div>
            <h2 className="m-0 text-[1.625rem] font-semibold tracking-tight text-[var(--eq-heading)]">What changes, and what doesn&apos;t</h2>
            <ul className="mt-3 mb-0 list-none space-y-2 p-0 text-[0.8125rem]">
              <li className="flex gap-2"><CheckCircle2 size={15} className="mt-0.5 shrink-0 text-[var(--eq-success)]" />No one can run off with the pot in a Solana Equb: the program, not the organizer, holds it.</li>
              <li className="flex gap-2"><CheckCircle2 size={15} className="mt-0.5 shrink-0 text-[var(--eq-success)]" />No disputes about order or amounts: they are fixed before the first round.</li>
              <li className="flex gap-2"><CheckCircle2 size={15} className="mt-0.5 shrink-0 text-[var(--eq-success)]" />If a round stalls past its deadline, contributors of that round can reclaim their deposit on-chain.</li>
              <li className="flex gap-2"><XCircle size={15} className="mt-0.5 shrink-0 text-[var(--eq-muted)]" />Technology cannot force a member who has already collected to keep paying. Choose your circle as carefully as you always have.</li>
            </ul>
          </div>
        </section>

        <section className="border-t border-[var(--eq-border)] bg-white">
          <div className="mx-auto max-w-6xl px-4 py-12">
            <h2 className="m-0 mb-5 text-[1.125rem] font-semibold text-[var(--eq-heading)]">Supported payment methods</h2>
            <div className="flex flex-wrap gap-2 text-[0.8125rem]">
              {["telebirr (via Chapa)", "CBE Birr (via Chapa)", "M-Pesa (via Chapa)", "Visa / Mastercard (via Chapa)", "Phantom wallet", "Solflare wallet"].map((m) => (
                <span key={m} className="rounded-full border border-[var(--eq-border)] px-3 py-1.5 text-[var(--eq-text)]">{m}</span>
              ))}
            </div>
            <p className="mt-3 mb-0 text-[0.75rem] text-[var(--eq-muted)]">Chapa methods depend on what Chapa offers for your account. This prototype uses Chapa test mode and Solana devnet only.</p>
          </div>
        </section>

        <section id="faq" className="mx-auto max-w-3xl px-4 py-16">
          <h2 className="m-0 mb-6 text-center text-[1.625rem] font-semibold tracking-tight text-[var(--eq-heading)]">Questions</h2>
          <LandingFaq />
        </section>

        <section className="bg-[var(--eq-primary)] text-white">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-10">
            <div>
              <h2 className="m-0 text-[1.375rem] font-semibold">Start your circle</h2>
              <p className="mt-1 mb-0 text-[0.8125rem] text-white/80">Create an Equb in a few minutes and share the code.</p>
            </div>
            <Link href={signedIn ? "/equbs/new" : "/sign-up"} className="btn !bg-white !px-5 !py-3 text-[0.875rem] !text-[var(--eq-primary)]">Create an Equb <ArrowRight size={16} /></Link>
          </div>
        </section>
      </main>

      <footer className="bg-[var(--eq-navy)] text-white/60">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-8 text-[0.75rem]">
          <EqubLogo light size={24} />
          <p className="m-0">© {new Date().getFullYear()} Equb. Built for the Dev3pack Global Hackathon 2026 · Addis Ababa.</p>
          <p className="m-0">Prototype — not a licensed financial service.</p>
        </div>
      </footer>
    </div>
  );
}
