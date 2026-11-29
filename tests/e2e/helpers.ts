import fs from "node:fs";
import path from "node:path";
import bs58 from "bs58";
import nacl from "tweetnacl";
import { Keypair } from "@solana/web3.js";
import { clerk, setupClerkTestingToken } from "@clerk/testing/playwright";
import type { Page } from "@playwright/test";

/** Real Clerk sign-in for the dev-instance test user (no app-side auth bypass). */
export async function signIn(page: Page, user: "test" | "e2e" = "test") {
  const { email } = JSON.parse(fs.readFileSync(`playwright/.auth/${user}-user.json`, "utf8"));
  await setupClerkTestingToken({ page });
  await page.goto("/");
  // Ticket strategy: Clerk's Backend API issues a one-time sign-in token for the
  // dev-instance test user (works with new-device "client trust" checks).
  // Clerk's dev instance throttles rapid repeated sign-ins of one test user; retry with backoff.
  for (let attempt = 1; ; attempt++) {
    try {
      await clerk.signIn({ page, emailAddress: email });
      break;
    } catch (e) {
      if (attempt >= 4) throw e;
      await page.waitForTimeout(2000 * attempt);
      await page.goto("/");
    }
  }
  await page.waitForFunction(() => !!(window as unknown as { Clerk?: { user?: unknown } }).Clerk?.user, null, { timeout: 30_000 });
}

/**
 * Verify a devnet test wallet for the signed-in user through the app's real
 * endpoints: server-issued nonce -> ed25519 signature -> server verification.
 * The keypair is persisted in .demo-wallets/ (gitignored) so reruns reuse it.
 */
export async function verifyTestWallet(page: Page, name = "e2e") {
  const file = path.join(".demo-wallets", `${name}.json`);
  fs.mkdirSync(".demo-wallets", { recursive: true });
  const kp = fs.existsSync(file)
    ? Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(file, "utf8"))))
    : Keypair.generate();
  if (!fs.existsSync(file)) fs.writeFileSync(file, JSON.stringify(Array.from(kp.secretKey)), { mode: 0o600 });
  const address = kp.publicKey.toBase58();
  const ch = await page.request.post("/api/wallet/challenge", { data: { address } });
  if (!ch.ok()) throw new Error(`challenge failed: ${ch.status()} ${await ch.text()}`);
  const { nonce, message } = await ch.json();
  const signature = bs58.encode(nacl.sign.detached(new TextEncoder().encode(message), kp.secretKey));
  const vr = await page.request.post("/api/wallet/verify", { data: { address, nonce, signature } });
  if (!vr.ok()) throw new Error(`verify failed: ${vr.status()} ${await vr.text()}`);
  return address;
}
