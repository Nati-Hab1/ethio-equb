# Notifications & audit log

[service.ts](service.ts): `notify()` writes in-app notifications with a `dedupeKey` (unique per user), so webhook
retries, re-syncs and page reloads never duplicate messages. `audit()` appends non-sensitive events to `audit_logs`.

Events notified: member joined, Equb started, payment verified/failed, on-chain contribution confirmed, round fully funded,
payout ready (recipient), payout completed, Equb completed, contribution due (≤ 3 days) and overdue (after grace).

**Reminders are lazy**: `generateDueReminders()` runs when the user opens any app page (see
[`(app)/layout.tsx`](../../app/%28app%29/layout.tsx)). There is **no background scheduler or email/SMS** in this MVP.
A Vercel Schedule hitting a cron route would be the next step.
