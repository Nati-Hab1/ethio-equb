import fs from "node:fs";
import { clerk, setupClerkTestingToken } from "@clerk/testing/playwright";
import type { Page } from "@playwright/test";

/** Real Clerk sign-in for the dev-instance test user (no app-side auth bypass). */
export async function signIn(page: Page, user: "test" | "e2e" = "test") {
  const { email } = JSON.parse(fs.readFileSync(`playwright/.auth/${user}-user.json`, "utf8"));
  await setupClerkTestingToken({ page });
  await page.goto("/");
  // Ticket strategy: Clerk's Backend API issues a one-time sign-in token for the
  // dev-instance test user (works with new-device "client trust" checks).
  await clerk.signIn({ page, emailAddress: email });
  await page.waitForFunction(() => !!(window as unknown as { Clerk?: { user?: unknown } }).Clerk?.user, null, { timeout: 30_000 });
}
