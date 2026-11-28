# Authentication & authorization

**Authentication = Clerk** (Core 3, `@clerk/nextjs` 7). **Authorization = per-Equb roles in our database.**

| File | Responsibility |
|---|---|
| [../../middleware.ts](../../middleware.ts) | `clerkMiddleware`: protects every page except `/`, `/sign-in`, `/sign-up` and the two Chapa server-to-server endpoints. API routes are left to return JSON 401s. |
| [session.ts](session.ts) | `requireUser()` (pages/actions, redirects) and `requireApiUser()` (routes, 401). Resolves the Clerk session **server-side** and lazily upserts a `users` row (Clerk → Neon sync). |
| [authorization.ts](authorization.ts) | `getEqubAccess(equbId, user)` → `{ isOrganizer, isMember }`; `requireOrganizer()` |
| [../../app/sign-in/[[...sign-in]]/page.tsx](../../app/sign-in/[[...sign-in]]/page.tsx), [sign-up](../../app/sign-up/[[...sign-up]]/page.tsx) | Clerk components in the adapted Velzon auth shell |
| [../../app/(app)/settings/page.tsx](../../app/%28app%29/settings/page.tsx) | Profile management (Clerk `<UserProfile>`) + wallet verification |

```mermaid
sequenceDiagram
  participant B as Browser
  participant M as middleware.ts (Clerk)
  participant S as Server component / route
  participant DB as Neon
  B->>M: request /equbs/:id (session cookie)
  M-->>B: redirect to /sign-in if no session
  M->>S: authenticated request
  S->>S: requireUser() — auth() from Clerk
  S->>DB: upsert users row by clerk_user_id
  S->>DB: getEqubAccess(equbId, user)
  alt not organizer and not member
    S-->>B: 404 (no existence leak)
  else organizer / member
    S-->>B: page with role-appropriate actions
  end
```

## Rules

- No global roles. A user can organise one Equb and be a member of another.
- **IDOR protection**: non-members receive *not found*, never *forbidden*, for Equb/contribution/payment ids.
  Contributions are additionally checked for ownership (`member.userId === user.id`) before checkout.
- Invite preview (`/join/[code]`) is the only way to see an Equb you are not in; it requires sign-in, is rate-limited
  (30/min/user) and codes are 8 chars from a 31-symbol alphabet (~8.5 × 10¹¹ combinations).
- Organizer-only: start, reorder, record manual ETB payout. Member-only: contribute, release on-chain payout.
- Wallet ownership is a separate proof — see [`../solana/README.md`](../solana/README.md#wallet-ownership).

## Configuration

`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in`, `NEXT_PUBLIC_CLERK_SIGN_UP_URL=/sign-up`.

## Testing

- IDOR / organizer-only: [`tests/integration/equb-lifecycle.test.ts`](../../../tests/integration/equb-lifecycle.test.ts) (`authorization` block).
- Redirects and 401s with real Clerk: [`tests/e2e/app.spec.ts`](../../../tests/e2e/app.spec.ts).
- E2E users are Clerk **development-instance** test users created through the Backend API
  ([`scripts/create-test-user.ts`](../../../scripts/create-test-user.ts)); there is no auth bypass in app code.

## Limitations

- No Clerk webhook: profile changes sync on next visit to Settings (`refreshUserProfile`). Deleted Clerk users keep their rows.
- Rate limits are per server instance (in-memory).
