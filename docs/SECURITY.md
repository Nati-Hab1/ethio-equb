# Security

> Equb is a **hackathon prototype**. It runs on Solana **devnet** with a demo token only and must not be used with
> real customer funds. Nothing here has been audited.

## Trust boundaries

| Boundary | Trusted? | Controls |
|---|---|---|
| Browser / client input | **No** | Zod validation; amounts and recipients always from DB/chain; signatures are hints |
| Clerk | Yes (identity) | server-side `auth()`; middleware gate |
| Our server + Neon | Yes (app data, chain mirror) | service-layer authorization, DB constraints, transactions |
| Solana program | Yes (token Equb custody) | open-source Rust, tests; upgrade authority is a trust point (below) |
| Solana RPC | Partially | reads confirmed data; config/PDA re-derivation; drift checks |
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
| Double counting / replays | unique signatures, conditional updates, row locks; program rejects a 2nd contribution per round | idempotency + `AlreadyContributed` tests |
| IDOR on Equbs | membership checks; 404 for non-members (pages, AI tools, sync) | integration + E2E |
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

All value moves on Solana: amounts come from program state, the program checks mint and vault, and the server records a
contribution or payout only after verifying the confirmed transaction, the emitted event and the vault's token-balance
delta. Settlement is idempotent (unique signatures). Wallet keys never touch our servers.

## AI security

Read-only tools, per-request user binding, minimised context, untrusted-text wrapping, no scoring, labelled fallback,
rate limiting. Model output is rendered as text (a small Markdown subset turned into React elements), never as HTML. See [AI README](../src/lib/ai/README.md#safety-rules).

## Data privacy

- Stored: name, email, avatar URL (from Clerk), verified wallet addresses, Equb records, payment references.
- **Not stored**: private keys, seed phrases, payment-card or mobile-money data.
- **On-chain**: only public keys, amounts, round numbers. No names or emails are written to Solana.
- Audit log metadata is non-sensitive (ids, references).
- Other members are shown to group members by name (needed for transparency); the AI sees first names only.

## Administrative privileges / trust assumptions

- **Program upgrade authority**: deployer wallet `BWbESPPNnkNQt9hrnjgfLY8CJBywekwphTj9vSgafGE8` (devnet). It could
  upgrade the program logic. Production: multisig or immutable after audit.
- **EQUSD mint authority**: the same deployer (demo token; it has no value).
- **App operators** (DB access) could alter mirror rows, but Equb money state can always be re-derived from the chain.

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
- The Gemini free tier is heavily rate-limited (≈20 requests/day for the primary model); the app degrades to a lighter
  model, then to rule-based text, but AI availability is not guaranteed.

## Before handling real money (not done)

- Licensing/authorization with the National Bank of Ethiopia for collecting and pooling customer funds; legal review of
  rotating-savings regulation and consumer protection.
- KYC/AML processes and any fiat on/off-ramp through a licensed provider; reconciliation and accounting controls.
- Independent smart-contract audit; mainnet USDC or another regulated stablecoin; upgrade-authority governance.
- Data-protection compliance (Ethiopia's Personal Data Protection Proclamation), retention policy, incident response.
