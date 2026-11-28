# Hackathon submission — Equb

| | |
|---|---|
| **Project** | Equb |
| **One-liner** | Equb brings Ethiopia's traditional rotating savings system into the digital age through transparent Solana-based escrow, accessible local payments, and AI-powered financial assistance. |
| **Event** | Dev3pack Global Hackathon 2026 (Solana University Hackathon), 27–29 Nov 2026 — Addis Ababa build station |
| **Contract / program address** | `FFibFJ1gkF7Zpot6YvBuCYW1UyLXiSeTb3SZHp9s1sxM` (Solana **devnet**) — [Explorer](https://explorer.solana.com/address/FFibFJ1gkF7Zpot6YvBuCYW1UyLXiSeTb3SZHp9s1sxM?cluster=devnet) |
| **Repository** | _add GitHub URL_ |
| **Live link** | _add Vercel URL after deploy_ |
| **Demo video** | _add YouTube/Loom URL (must be < 3:00)_ — script in [DEMO_GUIDE.md](DEMO_GUIDE.md#3-minute-video-script-hackathon-limit-under-3-minutes-strict) |

## Problem

An Equb (ዕቁብ) is a group that contributes a fixed amount every period; each period one member takes the whole pot until
all have been paid. It is one of Ethiopia's most widely used savings tools, but it depends on a trusted organizer
holding cash, handwritten records, and agreement about payout order. Disputes, misplaced funds, late payments and
members who stop paying after collecting are common failure modes.

## Solution

- **Solana Equbs**: contributions go to a vault owned by a Program Derived Address. The program enforces the amount,
  token, one contribution per member per round, a payout only to the pre-agreed recipient, only when the round is fully
  funded, and only once. The organizer cannot withdraw. Stalled rounds can be refunded to their contributors.
- **ETB Equbs via Chapa**: members without crypto pay in Birr (telebirr, CBE Birr, cards). Payments count only after
  server-side verification with Chapa. Clearly labelled: these funds are *not* secured by the smart contract.
- **AI assistant**: answers "when do I pay / who hasn't paid / when do I collect" in English or Amharic from verified
  records through read-only tools; it can never move money.

**What blockchain does not solve**: it cannot force a member who already received the pot to keep contributing. We
state this in the product and docs.

## Target users & Ethiopian relevance

Families, coworkers, market traders (e.g. Merkato shop owners), diaspora groups saving together. Built around
Ethiopian practice (fixed order, organizer role, weekly/monthly rounds, grace periods), local payment rails through
Chapa, Amharic support, Addis Ababa timezone display, and ETB-first copy.

## Why Solana is necessary

Custody is the core trust problem of Equb. A PDA-controlled vault with on-chain rules removes the organizer as custodian
and gives every member an independent, public audit trail (Explorer links per contribution and payout). Low fees make
weekly small-value contributions practical. The app treats the chain as the source of truth and verifies every
transaction it records ([sync.ts](../src/lib/solana/sync.ts)).

## How the program works

7 instructions — `initialize_equb`, `join_equb`, `set_payout_order`, `start_equb`, `contribute`, `release_payout`,
`claim_refund` — with invariants in [anchor/programs/equb/README.md](../anchor/programs/equb/README.md). 17 tests pass.

## Technical innovation

- Chain-verified mirror: client signatures are hints; the server re-derives the PDA, checks program/account
  membership, decodes Anchor events and cross-checks vault token deltas before writing anything.
- Any-member payout trigger: the organizer cannot block an eligible payout.
- One app, two honest trust models (on-chain escrow vs verified off-chain ledger) with no mixed-currency groups.
- AI grounded in deterministic facts, with tool-level authorization.

## Impact & business model (possibilities, not claims)

Impact: fewer disputes and losses in informal savings, digital records that could later support financial inclusion.
Business options: small organizer fee per round, premium features for large/associational Equbs, partnerships with
microfinance institutions. None validated yet.

## Roadmap

Chapa Transfers for ETB payouts; background chain indexer & scheduled reminders (SMS/Telegram); mobile (Solana
Mobile / Seeker) client; devnet USDC → regulated stablecoin on mainnet after audit; optional collateral/insurance
pools; multisig upgrade authority.

## Verified hackathon requirements

Sources: <https://hack.dev3pack.xyz/> and <https://hack.dev3pack.xyz/faq> (FAQ answers are client-rendered; a dated
snapshot is in [evidence/hackathon-faq-snapshot-2026-11-28.txt](evidence/hackathon-faq-snapshot-2026-11-28.txt)).

### Compliance matrix (official requirements)

| Official requirement | Official source | Implementation | Source files | Verification evidence | Status |
|---|---|---|---|---|---|
| Project must use Solana to be prize-eligible ("every project ships on Solana") | FAQ › Tracks & Prizes | Anchor program on devnet; app reads/writes via it | [lib.rs](../anchor/programs/equb/src/lib.rs), [sync.ts](../src/lib/solana/sync.ts) | [devnet deploy](evidence/devnet-deploy-output.txt), [12 devnet txs](evidence/solana-demo-devnet.json) | ✅ Met |
| Mainnet or devnet program address accepted | FAQ › Project Submission | devnet program `FFibFJ1…sxM` | [Anchor.toml](../anchor/Anchor.toml) | Explorer link above | ✅ Met |
| Submission: name, one-liner, description, contract address, images, demo video, repo, live link, team | FAQ › "What do I need to submit?" | this document + screenshots | [screenshots](screenshots/README.md) | — | ⏳ Video, repo URL, live URL to be added by team |
| Demo video under 3 minutes, real product demo | FAQ › demo video requirements | 3-minute script | [DEMO_GUIDE.md](DEMO_GUIDE.md) | — | ⏳ To record |
| Hard deadline Sunday 29 Nov 2026 (exact UTC hour in dashboard) | FAQ › Project Submission | — | — | — | ⏳ Check dashboard for hour |
| Teams of 1–4 | FAQ › Teams | — | — | — | Team to confirm |
| AI-generated code/tools allowed; team must understand and explain it | FAQ › Rules | Code documented for explanation; AI review guide | [AI_REVIEW_GUIDE.md](AI_REVIEW_GUIDE.md) | — | ✅ Disclosed below |
| Templates/open-source OK; be transparent about pre-existing vs new work | FAQ › Rules | Template disclosure below; git history starts with an untouched baseline commit | [README](../README.md#how-the-velzon-template-was-adapted) | `git log` (baseline `087bdf7`) | ✅ Met |
| Code of conduct | FAQ › Rules | — | — | — | n/a |

Not verifiable from public pages (documented, not assumed): exact submission hour/timezone, partner tracks, the
Ethiopia/Addis Ababa local-track rules and the $500 local prize criteria ("Local tracks — In selected countries" only),
open-source licensing requirement, sponsor obligations, any AI-reviewer instructions.

### Judging-criteria mapping

Official: two stages using Product and Technical rubrics; top 100 get code inspection, founder-market fit and live demo
verification. Key signals listed (FAQ › "How are projects judged?"):

| Signal | Where to look |
|---|---|
| Eligibility compliance | matrix above; Solana program on devnet |
| Product clarity | [landing](screenshots/general/landing-page-desktop.png), [dashboard](screenshots/dashboard/dashboard-overview.png), [DEMO_GUIDE](DEMO_GUIDE.md) |
| Real-world impact | Problem/Solution above; honest limits in [SECURITY](SECURITY.md) |
| Demo quality | [DEMO_GUIDE script](DEMO_GUIDE.md), [screenshots](screenshots/README.md) |
| Deployment | devnet program; Vercel instructions ([DEMO_GUIDE](DEMO_GUIDE.md#deploying-to-vercel)) |
| Repo quality | [AI_REVIEW_GUIDE](AI_REVIEW_GUIDE.md), module READMEs, [TEST_REPORT](TEST_REPORT.md) |
| Solana/SDK depth | PDAs, SPL CPI with PDA signer, events, Anchor TS client, wallet adapter, server-side tx verification |

No scores are claimed.

### Independently chosen goals (not hackathon requirements)

Chapa ETB payments, AI assistant (Gemini via Vercel AI SDK), Clerk, Neon, Amharic support, extensive docs.

## Submission checklist

- [x] Solana program deployed (devnet) and address recorded
- [x] Real devnet transactions demonstrating a full round
- [x] Screenshots of the running app
- [x] Tests run and reported
- [x] Template & AI-assistance disclosure
- [ ] Valid Chapa test key → run real ETB test payment, add receipt screenshot
- [ ] Gemini API key → capture assistant responses (EN + AM)
- [ ] Deploy to Vercel; add live link
- [ ] Push to GitHub; add repo link
- [ ] Record < 3 min demo video
- [ ] Submit in dashboard before the Sunday 29 Nov cutoff

## Disclosure: template, pre-existing code, AI assistance

- **Template**: the repository started as a Next.js 15 / Tailwind v4 re-implementation of the **Velzon** admin template
  (by Themesbrand), committed unchanged as the baseline (`087bdf7`). Reused: the vertical layout shell, sidebar/topbar
  structure, card/table/form styling patterns, auth-page layout, FAQ accordion, the `recharts` and `lucide-react`
  dependencies. Removed: ~90 demo routes and all demo components. Everything Equb-specific — schema, services, program,
  Solana/Chapa/AI integrations, pages, tests and docs — was written during the hackathon.
- **AI assistance**: the implementation was produced with an AI coding assistant (Claude Code) under the team's direction;
  the hackathon FAQ permits AI-generated code provided the team understands and can explain it.

## Known limitations

See [TEST_REPORT › Not tested / blocked](TEST_REPORT.md#not-tested--blocked-honest-list) and [SECURITY › Remaining risks](SECURITY.md#remaining-risks--known-limitations).
