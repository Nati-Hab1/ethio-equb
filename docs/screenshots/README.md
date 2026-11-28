# Screenshot index

Every image is a capture of the **running application** taken by Playwright
([tests/e2e/screenshots.spec.ts](../../tests/e2e/screenshots.spec.ts)), signed in as a real Clerk development-instance
test user, with data from the real Neon database and **Solana devnet**. Regenerate with `npm run screenshots`
(app running, demo data from `npm run demo:solana` and `npm run demo:seed`).

**Data labels.** "Demo data" badges mark records created by the seed/demo scripts. In the Solana Equb those demo
members' transactions are nonetheless **real devnet transactions**. In the ETB demo Equb, three members' payments are
**seeded (no money moved)** and labelled `seeded-demo (no money moved)`. No Chapa payment has been verified yet (see
[TEST_REPORT](../TEST_REPORT.md#not-tested--blocked-honest-list)). Summaries show **Rule-based** because no Gemini key was configured.

## General & authentication

| Screenshot | Shows | Feature / code | Data |
|---|---|---|---|
| ![](general/landing-page-desktop.png) **Landing (desktop)** | Hero, how it works, the two models with honest guarantees, AI, security, FAQ | [src/app/page.tsx](../../src/app/page.tsx) | static |
| ![](mobile/landing-page-mobile.png) **Landing (mobile)** | Responsive hero | same | static |
| ![](authentication/sign-in.png) **Sign in** | Clerk `<SignIn>` inside the adapted Velzon auth shell | [sign-in page](../../src/app/sign-in/[[...sign-in]]/page.tsx), [AuthShell](../../src/components/auth/AuthShell.tsx) | real Clerk dev instance |
| ![](authentication/sign-up.png) **Sign up** | Clerk `<SignUp>` | [sign-up page](../../src/app/sign-up/[[...sign-up]]/page.tsx) | real Clerk |

## Dashboard

| Screenshot | Shows | Code | Data |
|---|---|---|---|
| ![](dashboard/dashboard-overview.png) **Overview** | ETB and EQUSD totals kept separate, upcoming contributions, groups with round progress, payouts, chart, recent transactions, summary card | [dashboard/page.tsx](../../src/app/%28app%29/dashboard/page.tsx), [queries.ts](../../src/lib/equb/queries.ts) `getDashboard` | Neon; devnet-backed + seeded |
| ![](dashboard/notifications.png) **Notifications** | Idempotent in-app notifications (joins, payments, payouts, due reminders) | [notifications/page.tsx](../../src/app/%28app%29/notifications/page.tsx), [service.ts](../../src/lib/notifications/service.ts) | Neon |

## Equb management

| Screenshot | Shows | Code |
|---|---|---|
| ![](equb-management/create-equb-step1-details.png) **Create – step 1** | Name, description, rules | [CreateEqubForm.tsx](../../src/components/equb/CreateEqubForm.tsx) |
| ![](equb-management/create-equb-step2-contributions.png) **Create – step 2** | Payment model (one currency per Equb), amount, frequency, members, grace, start | same |
| ![](equb-management/create-equb-step3-review.png) **Create – step 3 review** | Deterministic pot (5 × 1,000 = 5,000 ETB), rounds, duration, estimated payout dates | [schedule.ts](../../src/lib/equb/schedule.ts), [money.ts](../../src/lib/equb/money.ts) |
| ![](equb-management/join-equb.png) **Join by code** | Invite code entry | [JoinCodeForm.tsx](../../src/components/equb/JoinCodeForm.tsx) |
| ![](equb-management/open-equb-invite-and-order.png) **Open Equb** | Invite card, payout-order editor, seats progress, calculated insights | [equbs/[equbId]/page.tsx](../../src/app/%28app%29/equbs/[equbId]/page.tsx), [PayoutOrderEditor.tsx](../../src/components/equb/PayoutOrderEditor.tsx) |
| ![](equb-management/my-equbs.png) **My Equbs** | Per-Equb roles (organizer / member), status, progress | [equbs/page.tsx](../../src/app/%28app%29/equbs/page.tsx) |

## Solana (devnet)

| Screenshot | Shows | Code | Evidence |
|---|---|---|---|
| ![](solana/solana-equb-round2-devnet.png) **Solana Equb, round 2** | Round 1 paid out on-chain, round 2 at 2/4 with Explorer proof links per contribution, on-chain account card | [sync.ts](../../src/lib/solana/sync.ts), [lib.rs](../../anchor/programs/equb/src/lib.rs) | [solana-demo-devnet.json](../evidence/solana-demo-devnet.json) |
| ![](solana/solana-round-progress.png) **Round progress** | Who paid, timestamps, signatures; wallet action for the viewer | [SolanaEqubActions.tsx](../../src/components/wallet/SolanaEqubActions.tsx) | same |
| ![](solana/solana-payout-confirmed.png) **Payout schedule** | Round 1 "Paid out" with on-chain payout signature | [equbs/[equbId]/page.tsx](../../src/app/%28app%29/equbs/[equbId]/page.tsx) | payout tx `5Z9yt38f…` |
| ![](solana/solana-explorer-payout-tx.png) **Solana Explorer** | The payout transaction: Success, Finalized, devnet | external (explorer.solana.com) | [link](https://explorer.solana.com/tx/5Z9yt38fgxFssW9FFef7wws3ncTteZHEq3d1r1CBkoqFveQNAhHrwijD6KdViubcQuN9QbddHM2AxWPKMMN5huYB?cluster=devnet) |
| ![](solana/wallet-verified.png) **Verified wallet** | Wallet linked by signed nonce (server-verified ed25519) | [wallet-verification.ts](../../src/lib/solana/wallet-verification.ts), [WalletVerification.tsx](../../src/components/wallet/WalletVerification.tsx) | verification performed by `scripts/solana-demo.ts` with the real keypair |

## Payments (ETB / Chapa)

| Screenshot | Shows | Code | Data |
|---|---|---|---|
| ![](payments/etb-equb-dashboard.png) **ETB Equb** | Round 1 at 3/4 (seeded), viewer's contribution unpaid, "Pay with Chapa" | [equbs/[equbId]/page.tsx](../../src/app/%28app%29/equbs/[equbId]/page.tsx) | **seeded** demo payments |
| ![](payments/contribution-checkout.png) **Checkout** | Server-derived amount, test-mode badge, attempts list, "Continue to Chapa" | [checkout/page.tsx](../../src/app/%28app%29/contributions/[contributionId]/checkout/page.tsx), [service.ts](../../src/lib/payments/chapa/service.ts) | real page; Chapa call blocked by invalid key |
| ![](payments/transaction-history.png) **Transactions** | Contributions + payouts with provider badges and Explorer/receipt links | [TransactionTable.tsx](../../src/components/equb/TransactionTable.tsx) | devnet txs |

Not captured (blocked): Chapa hosted checkout, verified Chapa receipt — requires a valid Chapa test key.

## AI assistant

| Screenshot | Shows | Code |
|---|---|---|
| ![](ai-assistant/ai-assistant-page.png) **Assistant page** | Honest "not configured" state (no Gemini key) | [assistant/page.tsx](../../src/app/%28app%29/assistant/page.tsx) |
| ![](ai-assistant/equb-summary-card.png) **Equb summary** | Rule-based summary from deterministic facts, explicitly labelled | [summary.ts](../../src/lib/ai/summary.ts), [AiSummaryCard.tsx](../../src/components/ai/AiSummaryCard.tsx) |

Not captured (blocked): Gemini chat responses (English/Amharic) — requires `GOOGLE_GENERATIVE_AI_API_KEY`.

## Mobile (390 × 844)

| ![](mobile/dashboard-mobile.png) Dashboard | ![](mobile/solana-equb-mobile.png) Solana Equb | ![](mobile/navigation-mobile.png) Navigation drawer |
|---|---|---|
