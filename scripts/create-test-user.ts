/**
 * Creates (or reuses) a Clerk DEVELOPMENT-instance test user for Playwright and
 * screenshots. Uses Clerk's Backend API with CLERK_SECRET_KEY; it does not
 * bypass authentication — Playwright then signs in through Clerk normally.
 *
 *   npx tsx scripts/create-test-user.ts            # demo/screenshot user
 *   npx tsx scripts/create-test-user.ts e2e        # separate user for E2E tests
 *
 * Credentials are written to playwright/.auth/<name>-user.json (gitignored).
 * Refuses to run against a production Clerk instance (sk_live_...).
 */
import fs from "node:fs";
import { randomBytes } from "node:crypto";
import { createClerkClient } from "@clerk/backend";
import "./lib/env";

async function main() {
  const secretKey = process.env.CLERK_SECRET_KEY ?? "";
  if (!secretKey.startsWith("sk_test_")) throw new Error("Only Clerk development instances (sk_test_) are allowed.");
  const clerk = createClerkClient({ secretKey });
  const kind = process.argv[2] === "e2e" ? "e2e" : "test";
  const email = kind === "e2e" ? "equb.e2e+clerk_test@example.com" : "equb.judge+clerk_test@example.com";
  const file = `playwright/.auth/${kind}-user.json`;
  fs.mkdirSync("playwright/.auth", { recursive: true });

  const existing = await clerk.users.getUserList({ emailAddress: [email] });
  let password: string;
  if (existing.data.length && fs.existsSync(file)) {
    password = JSON.parse(fs.readFileSync(file, "utf8")).password;
    console.log(`Reusing Clerk test user ${email}`);
  } else {
    password = `Eq-${randomBytes(12).toString("base64url")}!9`;
    if (existing.data.length) {
      await clerk.users.updateUser(existing.data[0].id, { password, skipPasswordChecks: true });
    } else {
      await clerk.users.createUser({ emailAddress: [email], password, firstName: kind === "e2e" ? "Eyob" : "Hanna", lastName: kind === "e2e" ? "Tester" : "Judge", skipPasswordChecks: true });
    }
    console.log(`Created Clerk test user ${email}`);
  }
  fs.writeFileSync(file, JSON.stringify({ email, password }, null, 2), { mode: 0o600 });
}

main().catch((e) => {
  console.error(e?.errors ?? e);
  process.exit(1);
});
