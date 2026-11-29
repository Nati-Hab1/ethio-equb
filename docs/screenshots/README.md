# Screenshot index

Every image is a capture of the **running application** taken by Playwright
([tests/e2e/screenshots.spec.ts](../../tests/e2e/screenshots.spec.ts)), signed in as a real Clerk development-instance
test user, with data from the real Neon database, **Solana devnet** and **real Gemini** responses. Regenerate with
`npm run screenshots` (app running; demo Equb from `npm run demo:solana`). Last regenerated 2026-11-29.

**Data labels.** "Demo data" badges mark records created by `scripts/solana-demo.ts`. Those demo members'
transactions are nonetheless **real devnet transactions** (EQUSD is a demo token with no value). The AI answers are
real model output for the shown questions.

## General & authentication

| Screenshot | Shows | Feature / code |
|---|---|---|
| ![](general/landing-page-desktop.png) **Landing (desktop)** | Hero, how it works, on-chain guarantees, AI, security, wallets, FAQ | [src/app/page.tsx](../../src/app/page.tsx) |
| ![](mobile/landing-page-mobile.png) **Landing (mobile)** | Responsive hero | same |
| ![](authentication/sign-in.png) **Sign in** | Clerk `<SignIn>` inside the adapted Velzon auth shell | [sign-in page](../../src/app/sign-in/[[...sign-in]]/page.tsx), [AuthShell](../../src/components/auth/AuthShell.tsx) |
| ![](authentication/sign-up.png) **Sign up** | Clerk `<SignUp>` | [sign-up page](../../src/app/sign-up/[[...sign-up]]/page.tsx) |

## Dashboard

| Screenshot | Shows | Code |
|---|---|---|
| ![](dashboard/dashboard-overview.png) **Overview** | Equb counts, EQUSD contributed on-chain, upcoming contribution, AI summary (`gemini-3.5-flash-lite`), groups with round progress, monthly chart, recent transactions | [dashboard/page.tsx](../../src/app/%28app%29/dashboard/page.tsx), [queries.ts](../../src/lib/equb/queries.ts) `getDashboard` |
| ![](dashboard/notifications.png) **Notifications** | Idempotent in-app notifications (joins, contributions, payouts, due reminders) | [notifications/page.tsx](../../src/app/%28app%29/notifications/page.tsx), [service.ts](../../src/lib/notifications/service.ts) |

## Equb management

| Screenshot | Shows | Code |
|---|---|---|
| ![](equb-management/create-equb-step1-details.png) **Create – step 1** | Name, description, rules | [CreateEqubForm.tsx](../../src/components/equb/CreateEqubForm.tsx) |
| ![](equb-management/create-equb-step2-contributions.png) **Create – step 2** | Solana escrow (EQUSD), amount, frequency, members, grace, start | same |
| ![](equb-management/create-equb-step3-review.png) **Create – step 3 review** | Deterministic pot (4 × 25 = 100 EQUSD), rounds, duration, estimated payout dates | [schedule.ts](../../src/lib/equb/schedule.ts), [money.ts](../../src/lib/equb/money.ts) |
| ![](equb-management/equb-pending-chain.png) **Awaiting on-chain setup** | After creation: the organizer's wallet signs `initialize_equb` + `join_equb` | [equbs/[equbId]/page.tsx](../../src/app/%28app%29/equbs/[equbId]/page.tsx), [SolanaEqubActions](../../src/components/wallet/SolanaEqubActions.tsx) |
| ![](equb-management/join-equb.png) **Join by code** | Invite code entry | [JoinCodeForm.tsx](../../src/components/equb/JoinCodeForm.tsx) |
| ![](equb-management/my-equbs.png) **My Equbs** | Per-Equb roles (organizer / member), status, progress | [equbs/page.tsx](../../src/app/%28app%29/equbs/page.tsx) |

## Solana (devnet)

| Screenshot | Shows | Code | Evidence |
|---|---|---|---|
| ![](solana/solana-equb-round2-devnet.png) **Solana Equb, round 2** | Round 1 paid out on-chain, round 2 at 2/4 with Explorer proof per contribution, on-chain account card | [sync.ts](../../src/lib/solana/sync.ts), [lib.rs](../../anchor/programs/equb/src/lib.rs) | [solana-demo-devnet.json](../evidence/solana-demo-devnet.json) |
| ![](solana/solana-round-progress.png) **Round progress** | Who paid, timestamps, signatures; wallet action for the viewer | [SolanaEqubActions.tsx](../../src/components/wallet/SolanaEqubActions.tsx) | same |
| ![](solana/solana-payout-confirmed.png) **Payout schedule** | Round 1 "Paid out" with on-chain payout signature | [equbs/[equbId]/page.tsx](../../src/app/%28app%29/equbs/[equbId]/page.tsx) | payout tx `5Z9yt38f…` |
| ![](solana/solana-explorer-payout-tx.png) **Solana Explorer** | The payout transaction: Success, Finalized, devnet | external (explorer.solana.com) | [link](https://explorer.solana.com/tx/5Z9yt38fgxFssW9FFef7wws3ncTteZHEq3d1r1CBkoqFveQNAhHrwijD6KdViubcQuN9QbddHM2AxWPKMMN5huYB?cluster=devnet) |
| ![](solana/wallet-verified.png) **Verified wallet + balances** | Wallet linked by signed nonce; live SOL and EQUSD balances | [wallet-verification.ts](../../src/lib/solana/wallet-verification.ts), [WalletBalances.tsx](../../src/components/wallet/WalletBalances.tsx) | verified by a real signature in `scripts/solana-demo.ts` |
| ![](solana/transaction-history.png) **Transactions** | Contributions + payouts with Explorer links | [TransactionTable.tsx](../../src/components/equb/TransactionTable.tsx) | devnet txs |

## AI assistant (real Gemini output)

| Screenshot | Shows | Code |
|---|---|---|
| ![](ai-assistant/ai-chat-english.png) **Chat (English)** | Tool use (read Equb list → read Equb status) and a correct answer: who paid round 2 and the next due date | [assistant.ts](../../src/lib/ai/assistant.ts), [AssistantChat.tsx](../../src/components/ai/AssistantChat.tsx) |
| ![](ai-assistant/ai-chat-amharic.png) **Chat (Amharic)** | Same data, answered in Amharic | same |
| ![](ai-assistant/dashboard-summary.png) **Dashboard summary** | AI phrasing of deterministic facts, labelled with the model | [summary.ts](../../src/lib/ai/summary.ts), [AiSummaryCard.tsx](../../src/components/ai/AiSummaryCard.tsx) |
| ![](ai-assistant/equb-summary-card.png) **Equb summary** | Per-Equb summary card | same |

## Mobile (390 × 844)

| ![](mobile/dashboard-mobile.png) Dashboard | ![](mobile/solana-equb-mobile.png) Solana Equb | ![](mobile/navigation-mobile.png) Navigation drawer |
|---|---|---|
