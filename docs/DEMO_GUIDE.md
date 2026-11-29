# Demo guide

Everything below uses **Solana devnet** and **EQUSD**, a demo token with no value. No real money moves.

Live app: <https://ethio-equb-aeqb.onrender.com> (Render free tier: the first load after ~15 min idle can take ~50 s).

## 1. Setup (local)

Prerequisites: Node 22+ (tested on 24), npm. For the program: Rust, Solana CLI (Agave), Anchor 1.2.2.

```bash
npm install
cp .env.example .env.local        # fill in the values (table below)
npm run db:migrate                # apply Drizzle migrations to Neon
npm run dev                       # http://localhost:3000
```

| Variable | Where to get it | Cost | Without it |
|---|---|---|---|
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | dashboard.clerk.com → API keys (development instance) | free | app can't authenticate |
| `DATABASE_URL` | console.neon.tech → Connection string (pooled); use a dedicated database | free tier | app can't start |
| `GOOGLE_GENERATIVE_AI_API_KEY` | aistudio.google.com/apikey (free tier, no billing) | free | labelled rule-based summaries; chat disabled |
| `AI_MODEL`, `AI_FALLBACK_MODEL` | optional; defaults `gemini-3.5-flash` / `gemini-3.5-flash-lite` | — | defaults used |
| `NEXT_PUBLIC_EQUB_PROGRAM_ID` | `FFibFJ1gkF7Zpot6YvBuCYW1UyLXiSeTb3SZHp9s1sxM` (deployed) | — | Equbs can't be created |
| `NEXT_PUBLIC_EQUB_TOKEN_MINT` | `8aXjKCRRZfvjnXccGreLddyhZaG3e6Tu6QEgJgSADSiY` (devnet EQUSD) or your own via `npm run solana:setup-token` | — | Equbs can't be created |

## 2. Demo data (optional, recommended)

```bash
# Sign in to the app once with your account first, then:
npm run demo:solana -- --organizer-email you@example.com   # real devnet Equb: round 1 paid out, round 2 at 2/4
```

`demo:solana` creates four demo keypairs in `.demo-wallets/` (gitignored). Your user gets `organizer.json`; import that
file into Phantom (Add/Connect wallet → Import private key, on **devnet**) to sign from the browser as that member.
Seeded members are labelled "Demo data"; their transactions are still real devnet transactions.

## 3. Wallets & test funds

1. Install the **Phantom** or **Solflare** browser extension (Chrome Web Store); create a wallet.
2. Switch it to **Devnet** (Phantom: Settings → Developer Settings → Testnet Mode → Solana Devnet; Solflare: Settings → Network → Devnet).
3. Devnet SOL for fees: <https://faucet.solana.com> (GitHub login raises limits).
4. EQUSD: `npm run solana:fund -- <YOUR_WALLET_ADDRESS> 500` (needs the deployer key that is the mint authority).
5. In the app: **Settings → Solana wallet** → connect → **Verify ownership** (signs a message; no fee). The Balances box
   then shows SOL and EQUSD. Phantom may list EQUSD as an unknown token.

## Demo: a full round (2–4 people)

Each member needs their own Equb account and verified wallet (a second Chrome profile works for testing).

| Step | Who | Action | Expected |
|---|---|---|---|
| 1 | Organizer | Create Equb → 25 EQUSD, 2–4 members | review shows pot & payout dates; Equb "Awaiting on-chain setup" |
| 2 | Organizer | **Create Equb on Solana** (wallet signs) | tx states: signing → confirming → server verifying; status "Open" |
| 3 | Members | Open invite link → **Join on-chain** | seats fill; payout order shown |
| 4 | Organizer | optional reorder (on-chain) → **Start Equb** | rules locked; round 1 "Collecting" |
| 5 | Each member | **Contribute from wallet** (balance shown) | row turns "Paid" with Explorer link; progress n/N |
| 6 | Any member | **Release payout** | recipient gets the full pot; round 1 "Paid out" with signature; round 2 starts |
| 7 | Anyone | Explorer link | Success/Finalized on devnet |
| 8 | Anyone | AI Assistant: "Summarize my Equb activity" / "የሚቀጥለው ክፍያዬ መቼ ነው?" | answer cites real statuses and dates |

This flow was completed in the browser with real wallets by the project owner on 2026-11-29 (the "112 Equb" in the database is completed). An
already-recorded scripted devnet run: [evidence/solana-demo-devnet.json](evidence/solana-demo-devnet.json) — payout
[`5Z9yt38f…`](https://explorer.solana.com/tx/5Z9yt38fgxFssW9FFef7wws3ncTteZHEq3d1r1CBkoqFveQNAhHrwijD6KdViubcQuN9QbddHM2AxWPKMMN5huYB?cluster=devnet).

## 3-minute video script (hackathon limit: **under 3 minutes, strict**)

| Time | Scene | Say |
|---|---|---|
| 0:00–0:20 | Landing | "Millions of Ethiopians save through Equb. It runs on trust in one organizer, paper ledgers and arguments about who's next." |
| 0:20–0:45 | Create form → review | "Equb puts the circle on Solana. Set the amount and members once; the payout schedule is calculated and locked before round one." |
| 0:45–1:10 | Equb detail, round table | "Contributions go into a vault the program controls — not the organizer. Each payment links to Solana Explorer." |
| 1:10–1:45 | Contribute → Release payout → Explorer | "When everyone has paid, any member can release the pot. The program sends it only to this round's member, once. Here's the devnet transaction." |
| 1:45–2:15 | AI assistant (English, then Amharic) | "The assistant answers in English or Amharic from your verified records — it can read, never pay." |
| 2:15–2:45 | Security section (landing) | "What blockchain fixes: custody and order. What it can't: forcing someone who's been paid to keep paying. We're honest about both." |
| 2:45–2:58 | Logo | "Equb — traditional savings, modern trust." |

## Troubleshooting

| Symptom | Fix |
|---|---|
| `429 Too Many Requests` from devnet | public RPC limit; wait, or set `SOLANA_RPC_URL` to a free Helius/QuickNode devnet URL; re-run `demo:solana --resume-equb <id>` |
| "Switch to your verified wallet" | the connected wallet differs from the verified one; switch accounts or verify the new one |
| "Not enough EQUSD" | `npm run solana:fund -- <address>` |
| Wallet shows mainnet | switch Phantom/Solflare to Devnet |
| Chat: "free AI quota may be used up" | the Gemini free tier allows few requests/day per model; the app already falls back to the lite model. Wait for the daily reset or use another key |
| Sign-in loops | ensure Clerk keys belong to the same instance; clear cookies for the site |

## Alternative paths when services are unavailable

- **No devnet access**: `npm run test:solana` (local validator) or start `solana-test-validator --bpf-program FFibFJ1gkF7Zpot6YvBuCYW1UyLXiSeTb3SZHp9s1sxM anchor/target/deploy/equb.so` and set `NEXT_PUBLIC_SOLANA_CLUSTER=localnet`, `NEXT_PUBLIC_SOLANA_RPC_URL=http://127.0.0.1:8899`.
- **No Neon**: `npm run db:local` (PGlite server on :5433) with `DATABASE_URL=postgres://postgres@127.0.0.1:5433/postgres` and `DATABASE_POOL_MAX=1`.
- **No AI key**: summaries fall back to labelled rule-based text.

## Deploying to Render (current deployment)

The repo includes a Blueprint, [`render.yaml`](../render.yaml): Node 24, `npm ci && NODE_OPTIONS= npm run build`, start
command `node --max-old-space-size=384 …/next start`, health check `/`, Frankfurt region, Free plan.

1. Open <https://dashboard.render.com/blueprint/new?repo=https://github.com/Nati-Hab1/ethio-equb> and sign in.
2. Render lists the `sync: false` secrets. Paste them from `.env.local`: Clerk keys, `DATABASE_URL`, Gemini key. For
   `NEXT_PUBLIC_APP_URL` use the URL Render assigned: `https://ethio-equb-aeqb.onrender.com`.
3. Apply. The first build takes a few minutes. Pushes to `main` auto-deploy.
4. `NEXT_PUBLIC_*` values are baked in at build time: if you change one later, use **Manual Deploy → Clear build cache & deploy**.
5. Run `npm run db:migrate` against the production `DATABASE_URL` when a new migration is added (from your machine).
6. Clerk development keys work on the Render domain as-is (with Clerk's "Development mode" badge); use a Clerk production
   instance for a custom domain.

Memory measured locally: build peaks at ~3.5 GB (Render build containers are separate from the instance), and the
running server uses ~330–370 MB, within the 512 MB Free/Starter limit. The memory cap is on the start command only —
an earlier `NODE_OPTIONS` env var also applied to the build and made it fail (fixed in `af8e2df`). Free instances sleep
after ~15 minutes idle; Starter avoids cold starts during judging.

## Deploying to Vercel (alternative)

1. Import the GitHub repo in Vercel (framework: Next.js, Node runtime).
2. Add all variables from `.env.example`; set `NEXT_PUBLIC_APP_URL` to the Vercel URL.
3. Add the domain to Clerk's allowed origins. Run `npm run db:migrate` against the production `DATABASE_URL`.
