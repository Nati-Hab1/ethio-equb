# Tests

| Suite | Path | Command | Needs |
|---|---|---|---|
| Unit | [unit/](unit/) | `npm test` | nothing |
| Integration (real Postgres engine) | [integration/](integration/) | `npm test` | nothing — in-memory **PGlite** with the real migrations ([helpers/db.ts](helpers/db.ts)) |
| Solana program | [../anchor/tests/](../anchor/tests/) | `npm run test:program` | Rust, Solana CLI, Anchor 1.2.2 |
| Chain → server → DB | [solana/](solana/) | `npm run test:solana` | Solana CLI (script starts a throwaway validator) + built program |
| Browser E2E | [e2e/app.spec.ts](e2e/app.spec.ts) | `npm run test:e2e -- --project=e2e` | running app, Clerk dev keys, DB; `npx tsx scripts/create-test-user.ts e2e` |
| Screenshots | [e2e/screenshots.spec.ts](e2e/screenshots.spec.ts) | `npm run screenshots` | running app + demo data; `npx tsx scripts/create-test-user.ts` |

No mocks: every suite runs real code against real engines (PGlite Postgres with the production migrations, a real
local Solana validator, the running app with a real Clerk dev instance and Neon). The round-engine integration tests
call the same service functions the chain sync calls; the chain path itself is covered by `solana/sync.test.ts`. Results and counts: [docs/TEST_REPORT.md](../docs/TEST_REPORT.md). JSON reports are written to
[docs/evidence/](../docs/evidence/).
