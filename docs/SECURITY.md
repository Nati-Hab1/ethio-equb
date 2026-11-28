# Security

> Equb is a **hackathon prototype**. It runs on Solana **devnet** and Chapa **test mode** only and must not be used with
> real customer funds. Nothing here has been audited.

## Trust boundaries

| Boundary | Trusted? | Controls |
|---|---|---|
| Browser / client input | **No** | Zod validation; amounts and recipients always from DB/chain; signatures are hints |
| Clerk | Yes (identity) | server-side `auth()`; middleware gate |
| Our server + Neon | Yes (ETB ledger, mirror) | service-layer authorization, DB constraints, transactions |
| Solana program | Yes (token Equb custody) | open-source Rust, tests; upgrade authority is a trust point (below) |
| Solana RPC | Partially | reads confirmed data; config/PDA re-derivation; drift checks |
| Chapa | Yes (ETB payment status) | always re-verified via API; webhooks HMAC-checked |
| Gemini | **No** (output untrusted) | read-only tools, minimised data, no action capability |
| Equb names/rules (user text) | **No** | escaped by React; wrapped as untrusted for the AI |

## Threat model (selected)

| Threat | Mitigation | Test |
|---|---|---|
| Organizer runs off with the pot (Solana) | vault authority = PDA; no withdraw instruction | program tests (all transfers) |
| Payout redirected to attacker | recipient must own `recipient_token` and equal `members[round]` | `WrongRecipient` test |
| Premature / duplicate payout | full bitmask required; atomic advance; DB unique `round_id` | `RoundIncomplete`, replay `WrongRound`, DB test |
| Wrong amount / fake token | amount from state; mint constrained | `WrongMint`, exact balance assertions |
| Vault or Equb account substitution | `address = equb.vault`; PDA seeds + bump checks | `WrongVault` |
| Forged "I paid" signature | server verifies tx program + PDA + events + vault delta | forged-hint test |
| Fake Chapa success via redirect | verify API with status/amount/currency/ref checks | `evaluateChapaVerification` tests |
| Forged webhook | HMAC-SHA256 constant-time; then re-verify | unit + E2E (401) |
| Double payment / replays | unique refs, conditional updates, row locks, `duplicate` status | idempotency tests |
| IDOR on Equbs/contributions/payments | membership/ownership checks; 404 for non-members | integration + E2E |
| Invite enumeration | 8-char CSPRNG codes, auth required, 30/min rate limit | — |
| Wallet spoofing | signed single-use nonce, 10-min expiry, one account per wallet | ed25519 tests |
| Prompt injection exfiltration | access decided in code; user text marked untrusted | AI access tests |
| Secret leakage | server-only modules (`server-only`), no secrets in `NEXT_PUBLIC_*`, `.env*` gitignored | repo scan below |

## Authentication & authorization

See [src/lib/auth/README.md](../src/lib/auth/README.md). Roles are per Equb; organizer-only and member-only actions are
enforced in services, not in the UI.

## Blockchain security

See [anchor/programs/equb/README.md](../anchor/programs/equb/README.md#invariants-and-where-they-are-enforced).
Checked arithmetic, signer checks (`Signer`, `has_one`), PDA seed validation, token mint/authority constraints,
`overflow-checks = true`.

## Payment security

Hosted checkout (no card/PIN data touches our servers); secret key server-only; verification before settlement;
idempotent settlement; duplicate detection. See [Chapa README](../src/lib/payments/chapa/README.md).

## AI security

Read-only tools, per-request user binding, minimised context, untrusted-text wrapping, no scoring, labelled fallback,
rate limiting. See [AI README](../src/lib/ai/README.md#safety-rules).

## Data privacy

- Stored: name, email, avatar URL (from Clerk), verified wallet addresses, Equb records, payment references.
- **Not stored**: private keys, seed phrases, card data, mobile-money PINs, Chapa checkout credentials.
- **On-chain**: only public keys, amounts, round numbers. No names or emails are written to Solana.
- Audit log metadata is non-sensitive (ids, references).
- Other members are shown to group members by name (needed for transparency); the AI sees first names only.

## Administrative privileges / trust assumptions

- **Program upgrade authority**: deployer wallet `BWbESPPNnkNQt9hrnjgfLY8CJBywekwphTj9vSgafGE8` (devnet). It could
  upgrade the program logic. Production: multisig or immutable after audit.
- **EQUSD mint authority**: the same deployer (demo token; it has no value).
- **App operators** (DB access) could alter ETB ledger rows; Solana Equb state can always be re-derived from chain.
- **ETB organizer** records payouts manually: members must trust the organizer for ETB payouts (labelled in UI).

## Other measures

Security headers (`nosniff`, `X-Frame-Options: DENY`, referrer policy, permissions policy) in `next.config.ts`;
CSRF on server actions handled by Next.js origin checks; per-user rate limits on payments, wallet, AI, joins.

## Secrets check

`.env.local`, `.clerk/`, `.demo-wallets/`, `playwright/.auth/`, `anchor/target/` and the local DB are gitignored.
Before each commit we grep the staged file list for env/keypair/auth paths (none committed). No private keys are in
the repository; the program keypair lives in `anchor/target/deploy/` (ignored).

## Remaining risks & known limitations

- Not audited; no formal verification; no fuzzing of the program.
- Social default risk: members who already collected can stop paying; only the stalled round is refundable.
- Rate limiting is per instance; no WAF/bot protection configured.
- No background reconciliation job for ETB payments that complete after the user leaves (webhook + manual check exist).
- Chapa webhook's `chapa-signature` header form (HMAC of the secret) doesn't bind the payload — acceptable only because
  webhooks merely trigger re-verification.

## Before handling real money (not done)

- Licensing/authorization with the National Bank of Ethiopia for collecting and pooling customer funds; legal review of
  rotating-savings regulation and consumer protection.
- Chapa live merchant approval, KYC/AML processes, settlement and refund procedures; Transfers API for payouts.
- Custody model for pooled ETB (trust account / licensed partner); reconciliation and accounting controls.
- Independent smart-contract audit; mainnet USDC or another regulated stablecoin; upgrade-authority governance.
- Data-protection compliance (Ethiopia's Personal Data Protection Proclamation), retention policy, incident response.
