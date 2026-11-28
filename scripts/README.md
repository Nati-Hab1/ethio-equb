# Scripts

All scripts refuse to run against mainnet ([lib/env.ts](lib/env.ts) `assertNotMainnet`) and load `.env.local`.
The deployer keypair (`~/.config/solana/id.json` or `SOLANA_KEYPAIR`) is read locally and never printed or committed.

| Command | Script | What it does |
|---|---|---|
| `npm run solana:setup-token` | [setup-token.ts](setup-token.ts) | creates the EQUSD demo SPL mint (6 decimals); prints `NEXT_PUBLIC_EQUB_TOKEN_MINT` |
| `npm run solana:fund -- <ADDR> [amount]` | [fund-wallet.ts](fund-wallet.ts) | mints EQUSD to a wallet (+0.1 SOL for fees if the deployer can spare it) |
| `npm run demo:solana -- [--organizer-email E] [--resume-equb ID]` | [solana-demo.ts](solana-demo.ts) | 4-member Equb on-chain: initialize, joins, start, 4 contributions, payout, 2 round-2 contributions. DB filled **only** via server sync. Writes `docs/evidence/solana-demo-<cluster>.json`. Demo keypairs go to `.demo-wallets/` (gitignored). |
| `npm run demo:seed -- --viewer-email E` | [seed-demo.ts](seed-demo.ts) | ETB demo Equb; three members' payments are **seeded (no money moved)** and labelled; the viewer's own contribution stays unpaid for a real Chapa test payment |
| `npx tsx scripts/create-test-user.ts [e2e]` | [create-test-user.ts](create-test-user.ts) | Clerk **dev-instance** test user via Backend API (refuses `sk_live_`) |
| `npm run test:solana` | [test-solana.sh](test-solana.sh) | throwaway local validator + chain→DB integration test |
| `npm run db:local` | `pglite-server` | optional local Postgres-compatible DB on :5433 (`DATABASE_POOL_MAX=1`) |
