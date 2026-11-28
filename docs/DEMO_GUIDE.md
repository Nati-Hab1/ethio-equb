# Demo guide

Everything below uses **Solana devnet** and **Chapa test mode**. No real money moves.

## 1. Setup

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
| `DATABASE_URL` | console.neon.tech → Connection string (pooled) | free tier | app can't start |
| `CHAPA_SECRET_KEY` (`CHASECK_TEST-…`) | dashboard.chapa.co → Settings → API (test mode) | free | ETB checkout disabled |
| `CHAPA_WEBHOOK_SECRET` | any long random string; paste the same in Chapa → Webhooks | free | webhooks rejected (callback/return still verify) |
| `GOOGLE_GENERATIVE_AI_API_KEY` | aistudio.google.com/apikey (free tier, no billing) | free | labelled rule-based summaries; chat disabled |
| `NEXT_PUBLIC_EQUB_PROGRAM_ID` | `FFibFJ1gkF7Zpot6YvBuCYW1UyLXiSeTb3SZHp9s1sxM` (deployed) | — | Solana Equbs disabled |
| `NEXT_PUBLIC_EQUB_TOKEN_MINT` | `8aXjKCRRZfvjnXccGreLddyhZaG3e6Tu6QEgJgSADSiY` (devnet EQUSD) or your own via `npm run solana:setup-token` | — | Solana Equbs disabled |

## 2. Demo data (optional, recommended)

```bash
# Sign in to the app once with your account first, then:
npm run demo:solana -- --organizer-email you@example.com   # real devnet Equb, round 1 paid out, round 2 at 2/4
npm run demo:seed   -- --viewer-email   you@example.com   # ETB Equb, 3 seeded payments, yours unpaid
```

`demo:solana` creates four demo keypairs in `.demo-wallets/` (gitignored). Your user gets `organizer.json`; import that
file into Phantom (Settings → Add/Connect wallet → Import private key, **devnet**) to sign from the browser as that member.
Seeded members are labelled "Demo data"; their Solana transactions are still real devnet transactions.

## 3. Devnet wallets & tokens

1. Install Phantom or Solflare, switch the network to **Devnet**.
2. Get devnet SOL for fees: <https://faucet.solana.com> (GitHub login raises limits).
3. Get EQUSD: `npm run solana:fund -- <YOUR_WALLET_ADDRESS> 500` (needs the deployer key that is the mint authority;
   judges: ask the team, or create your own mint with `npm run solana:setup-token` and set `NEXT_PUBLIC_EQUB_TOKEN_MINT`).
4. In the app: Settings → Solana wallet → connect → **Verify ownership** (signs a message; no fee).

## Primary demo: Solana Equb (3–4 people)

| Step | Who | Action | Expected |
|---|---|---|---|
| 1 | Organizer | Create Equb → *Solana escrow*, 25 EQUSD, 3–4 members | review shows pot & payout dates; Equb in "Awaiting on-chain setup" |
| 2 | Organizer | **Create Equb on Solana** (wallet signs) | tx states: signing → confirming → server verifying; status "Open" |
| 3 | Members | Open invite link → **Join on-chain** | seats fill; payout order shown |
| 4 | Organizer | optional reorder (on-chain) → **Start Equb** | rules locked; round 1 "Collecting" |
| 5 | Each member | **Contribute from wallet** (balance shown) | row turns "Paid" with Explorer link; progress n/N |
| 6 | Any member | **Release payout** | recipient gets full pot; round 1 "Paid out" with signature; round 2 starts |
| 7 | Anyone | Explorer link | Success/Finalized on devnet |
| 8 | Anyone | AI Assistant: "Summarize my Equb activity" | answer cites real statuses (needs Gemini key) |

Already-recorded devnet run: [evidence/solana-demo-devnet.json](evidence/solana-demo-devnet.json) — payout
[`5Z9yt38f…`](https://explorer.solana.com/tx/5Z9yt38fgxFssW9FFef7wws3ncTteZHEq3d1r1CBkoqFveQNAhHrwijD6KdViubcQuN9QbddHM2AxWPKMMN5huYB?cluster=devnet).

## Secondary demo: ETB via Chapa (test mode)

1. Run `npm run demo:seed -- --viewer-email you@example.com` (or create an ETB Equb and have members join).
2. Open *Merkato Traders Equb (demo)* → **Pay 500.00 ETB with Chapa** → checkout page → **Continue to Chapa**.
3. On Chapa's test checkout choose telebirr and use `0900123456` (success test number), or card `4200 0000 0000 0000`, 12/34, CVV 123.
4. You return to `/payments/result`: the server verifies with Chapa and shows **Verified** with the Chapa reference.
5. The round reaches 4/4 → "Payout ready" → organizer records the manual ETB payout reference → round 2 starts.

> Status: **not yet run against Chapa** — the currently configured key is rejected by Chapa (`401`). With a valid
> `CHASECK_TEST-` key the above works without code changes.

To test webhooks locally, expose the app (e.g. `cloudflared tunnel --url http://localhost:3000`) and set
`https://<tunnel>/api/payments/chapa/webhook` in Chapa's dashboard.

## 3-minute video script (hackathon limit: **under 3 minutes, strict**)

| Time | Scene | Say |
|---|---|---|
| 0:00–0:20 | Landing | "Millions of Ethiopians save through Equb. It runs on trust in one organizer, paper ledgers and arguments about who's next." |
| 0:20–0:40 | Create form → review | "Equb puts the circle online. Set the amount and members once; the payout schedule is calculated and locked before round one." |
| 0:40–1:05 | Solana Equb detail, round table | "In a Solana Equb, contributions go into a vault the program controls — not the organizer. Each payment links to Solana Explorer." |
| 1:05–1:35 | Contribute → Release payout → Explorer | "When everyone has paid, any member can release the pot. The program sends it only to this round's member, once. Here's the devnet transaction." |
| 1:35–2:00 | ETB Equb → checkout | "No crypto? Pay in Birr with telebirr or CBE Birr through Chapa. We mark it paid only after verifying with Chapa's API." |
| 2:00–2:25 | Dashboard summary / assistant | "The assistant answers in English or Amharic from your verified records — it can read, never pay." |
| 2:25–2:50 | Security slide (landing section) | "What blockchain fixes: custody and order. What it can't: forcing someone who's been paid to keep paying. We're honest about both." |
| 2:50–2:58 | Logo | "Equb — traditional savings, modern trust." |

## Troubleshooting

| Symptom | Fix |
|---|---|
| `429 Too Many Requests` from devnet | public RPC limit; wait, or set `SOLANA_RPC_URL` to a free Helius/QuickNode devnet URL; re-run `demo:solana --resume-equb <id>` |
| "Switch to your verified wallet" | the connected wallet differs from the verified one; switch accounts or verify the new one |
| "Not enough EQUSD" | `npm run solana:fund -- <address>` |
| Wallet shows mainnet | switch Phantom/Solflare to Devnet |
| Chapa "Could not start the Chapa checkout" | check `CHAPA_SECRET_KEY` (must start `CHASECK_TEST-`) |
| Sign-in loops | ensure Clerk keys belong to the same instance; clear cookies for localhost |

## Alternative paths when services are unavailable

- **No devnet access**: `npm run test:solana` (local validator) or start `solana-test-validator --bpf-program FFibFJ1gkF7Zpot6YvBuCYW1UyLXiSeTb3SZHp9s1sxM anchor/target/deploy/equb.so` and set `NEXT_PUBLIC_SOLANA_CLUSTER=localnet`, `NEXT_PUBLIC_SOLANA_RPC_URL=http://127.0.0.1:8899`.
- **No Neon**: `npm run db:local` (PGlite server on :5433) with `DATABASE_URL=postgres://postgres@127.0.0.1:5433/postgres` and `DATABASE_POOL_MAX=1`.
- **No AI key**: summaries fall back to labelled rule-based text.

## Deploying to Render

The repo includes a Blueprint, [`render.yaml`](../render.yaml): Node 24, `npm ci && npm run build`, start command
`next start`, health check `/`, Frankfurt region, Free plan.

1. Open <https://dashboard.render.com/blueprint/new?repo=https://github.com/Nati-Hab1/ethio-equb> and sign in.
2. Render lists the `sync: false` secrets. Paste them from `.env.local`: Clerk keys, `DATABASE_URL`, Chapa keys,
   Gemini key (optional). For `NEXT_PUBLIC_APP_URL` use the URL Render assigned: `https://ethio-equb-aeqb.onrender.com`.
3. Apply. The first build takes a few minutes.
4. `NEXT_PUBLIC_*` values are baked in at build time: if you change one later, use **Manual Deploy → Clear build cache & deploy**.
5. Chapa: set the webhook URL to `https://<render-url>/api/payments/chapa/webhook`. Clerk development keys work on
   the Render domain as-is (with Clerk's "Development mode" badge); use a Clerk production instance for a custom domain.

Memory measured locally: build peaks at ~3.5 GB (Render build containers are separate from the instance), and the
running server uses ~330–370 MB, within the 512 MB Free/Starter limit. Free instances sleep after ~15 minutes
idle; Starter avoids cold starts during judging.

## Deploying to Vercel

1. Push to GitHub; import in Vercel (framework: Next.js, Node runtime).
2. Add all variables from `.env.example` in Project → Settings → Environment Variables; set `NEXT_PUBLIC_APP_URL` to the
   Vercel URL.
3. Clerk: add the Vercel domain to the instance's allowed origins. Chapa: set webhook URL to `https://<domain>/api/payments/chapa/webhook`.
4. Run `npm run db:migrate` against the production `DATABASE_URL` (from your machine or a CI step).
5. The Solana program is already on devnet; no Vercel step needed.
