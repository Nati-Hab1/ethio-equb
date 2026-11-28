"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";

/** FAQ accordion (adapted from the Velzon FAQ component). */
const faqs = [
  { q: "What is an Equb?", a: "An Equb (ዕቁብ) is a rotating savings group. Members contribute the same amount every period, and each period one member receives the whole pot, until everyone has received it once." },
  { q: "Do I need a crypto wallet?", a: "No. Birr Equbs work with Chapa (telebirr, CBE Birr, cards). A Solana wallet such as Phantom or Solflare is only needed for Solana escrow Equbs." },
  { q: "Can the organizer take the money?", a: "In a Solana Equb, no: contributions sit in a vault that only the Equb program controls, and it can only pay the scheduled member after everyone has paid. In a Birr Equb the money moves through Chapa and the organizer's payout is recorded in the app, so you still rely on the organizer for the transfer." },
  { q: "What if someone doesn't pay?", a: "The round cannot pay out until everyone has contributed, and the app shows exactly who is outstanding. For Solana Equbs, if a round stalls past its deadline plus grace period, contributors of that round can reclaim their deposit. No system can force a member who already collected to keep paying." },
  { q: "Is this real money?", a: "Not in this prototype. It runs on Solana devnet with a demo token (EQUSD) and Chapa test mode. Handling real funds would require licensing, merchant approval and a security audit." },
  { q: "What does the AI assistant see?", a: "Only your own Equb records, read-only. It cannot pay, sign, or change anything, and it is instructed never to judge members' trustworthiness." },
];

export default function LandingFaq() {
  const [open, setOpen] = useState(0);
  return (
    <div className="space-y-2">
      {faqs.map((f, i) => {
        const isOpen = open === i;
        return (
          <div key={f.q} className="overflow-hidden rounded-lg border border-[var(--eq-border)] bg-white">
            <h3 className="m-0">
              <button
                type="button"
                onClick={() => setOpen(isOpen ? -1 : i)}
                aria-expanded={isOpen}
                aria-controls={`faq-${i}`}
                className="flex w-full cursor-pointer items-center justify-between border-0 bg-transparent px-5 py-4 text-left text-[0.875rem] font-medium text-[var(--eq-heading)]"
              >
                {f.q}
                <ChevronDown size={16} className={`shrink-0 text-[var(--eq-muted)] transition-transform ${isOpen ? "rotate-180" : ""}`} aria-hidden />
              </button>
            </h3>
            {isOpen && <div id={`faq-${i}`} className="px-5 pb-4 text-[0.8125rem] leading-relaxed text-[var(--eq-text)]">{f.a}</div>}
          </div>
        );
      })}
    </div>
  );
}
