# App routes & API (Next.js App Router)

Server Components by default; client components only where interaction is needed. Every authenticated page lives in
the `(app)` route group whose [layout](%28app%29/layout.tsx) calls `requireUser()`, generates due reminders and renders the
adapted Velzon shell ([`DashboardLayout`](../components/layout/DashboardLayout.tsx)).

## Pages

| Route | File | Purpose |
|---|---|---|
| `/` | [page.tsx](page.tsx) | Landing |
| `/sign-in`, `/sign-up` | [sign-in](sign-in/[[...sign-in]]/page.tsx), [sign-up](sign-up/[[...sign-up]]/page.tsx) | Clerk |
| `/dashboard` | [(app)/dashboard](%28app%29/dashboard/page.tsx) | Overview |
| `/equbs` | [(app)/equbs](%28app%29/equbs/page.tsx) | My Equbs |
| `/equbs/new` | [(app)/equbs/new](%28app%29/equbs/new/page.tsx) | Create (3 steps) |
| `/equbs/[equbId]` | [(app)/equbs/[equbId]](%28app%29/equbs/[equbId]/page.tsx) | Equb details: round, members, schedule, insights, on-chain card, role-specific actions |
| `/join`, `/join/[code]` | [(app)/join](%28app%29/join/page.tsx), [[code]](%28app%29/join/[code]/page.tsx) | Join by code / invite preview |
| `/contributions/[id]/checkout` | [checkout](%28app%29/contributions/[contributionId]/checkout/page.tsx) | ETB checkout |
| `/payments/result` | [result](%28app%29/payments/result/page.tsx) | Chapa return page + receipt |
| `/transactions` | [transactions](%28app%29/transactions/page.tsx) | History |
| `/assistant` | [assistant](%28app%29/assistant/page.tsx) | AI chat |
| `/notifications` | [notifications](%28app%29/notifications/page.tsx) | In-app notifications |
| `/settings` | [settings](%28app%29/settings/page.tsx) | Clerk profile + wallet verification |

Server actions: [`(app)/equbs/actions.ts`](%28app%29/equbs/actions.ts) (create, join ETB, start ETB, payout order, manual payout),
[`(app)/notifications/actions.ts`](%28app%29/notifications/actions.ts).

## API

| Endpoint | Auth | Purpose |
|---|---|---|
| `POST /api/payments/chapa/initialize` | Clerk | start checkout |
| `GET /api/payments/chapa/callback` | public (re-verifies) | Chapa callback |
| `POST /api/payments/chapa/webhook` | HMAC signature | Chapa webhook |
| `POST /api/payments/chapa/verify` | Clerk + ownership | reconcile a pending payment |
| `POST /api/wallet/challenge`, `/api/wallet/verify` | Clerk | wallet ownership proof |
| `POST /api/solana/sync` | Clerk | verify hint signature + mirror chain state |
| `POST /api/ai/chat`, `/api/ai/summary` | Clerk | AI assistant / summaries |

All handlers: Zod-validate input, use `AppError` → safe JSON errors ([`src/lib/errors.ts`](../lib/errors.ts)), and apply
per-user rate limits where sensitive. Security headers are set in [`next.config.ts`](../../next.config.ts).
