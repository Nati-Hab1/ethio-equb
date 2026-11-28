/**
 * Regenerates docs/screenshots/** from the RUNNING app with real data.
 *   npm run screenshots   (app must be running; demo data from demo:solana / demo:seed)
 * Nothing here mocks responses: each image is what the signed-in test user sees.
 */
import { expect, test, type Page } from "@playwright/test";
import { setupClerkTestingToken } from "@clerk/testing/playwright";
import { signIn } from "./helpers";

const DIR = "docs/screenshots";
const shot = (page: Page, path: string, fullPage = true) => page.screenshot({ path: `${DIR}/${path}`, fullPage, animations: "disabled" });

async function settle(page: Page) {
  await page.waitForLoadState("networkidle", { timeout: 4000 }).catch(() => {}); // Clerk polls, so never fully idle
  // Hide the Next.js dev-tools badge so it doesn't appear in product screenshots.
  await page.addStyleTag({ content: "nextjs-portal{display:none!important}" }).catch(() => {});
  await page.waitForTimeout(600);
}

async function openEqub(page: Page, name: string) {
  await page.goto("/equbs");
  await page.getByRole("link", { name: new RegExp(name) }).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(name);
  await settle(page);
}

test.describe.configure({ mode: "serial" });

test("public pages", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await setupClerkTestingToken({ page });
  await page.goto("/");
  await settle(page);
  await shot(page, "general/landing-page-desktop.png");
  await page.goto("/sign-in");
  await page.locator(".cl-rootBox, .cl-signIn-root").first().waitFor({ timeout: 45_000 }).catch(() => {});
  await settle(page);
  await shot(page, "authentication/sign-in.png", false);
  await page.goto("/sign-up");
  await page.locator(".cl-rootBox, .cl-signUp-root").first().waitFor({ timeout: 30_000 }).catch(() => {});
  await settle(page);
  await shot(page, "authentication/sign-up.png", false);
  await ctx.close();

  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const m = await mobile.newPage();
  await m.goto("/");
  await settle(m);
  await shot(m, "mobile/landing-page-mobile.png", false);
  await mobile.close();
});

test("dashboard and lists", async ({ page }) => {
  await signIn(page);
  await page.goto("/dashboard");
  await page.getByTestId("ai-summary").getByText(/AI ·|Rule-based/).waitFor();
  await settle(page);
  await shot(page, "dashboard/dashboard-overview.png");
  await page.goto("/equbs");
  await settle(page);
  await shot(page, "equb-management/my-equbs.png");
  await page.goto("/transactions");
  await settle(page);
  await shot(page, "payments/transaction-history.png");
  await page.goto("/notifications");
  await settle(page);
  await shot(page, "dashboard/notifications.png");
});

test("create and join flows", async ({ page }) => {
  await signIn(page);
  await page.goto("/equbs/new");
  await page.getByLabel("Equb name").fill("Family Savings Circle");
  await page.getByLabel(/Description/).fill("Monthly savings for school fees.");
  await settle(page);
  await shot(page, "equb-management/create-equb-step1-details.png");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByText("Ethiopian Birr via Chapa").click();
  await page.getByLabel(/Contribution per member/).fill("1000");
  await page.getByLabel(/Number of members/).fill("5");
  await settle(page);
  await shot(page, "equb-management/create-equb-step2-contributions.png");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("5,000.00 ETB").first()).toBeVisible();
  await settle(page);
  await shot(page, "equb-management/create-equb-step3-review.png");
  await page.goto("/join");
  await page.getByLabel("Invite code").fill("9PZC9XVY");
  await settle(page);
  await shot(page, "equb-management/join-equb.png", false);
});

test("open Equb: invite + payout order", async ({ page }) => {
  await signIn(page);
  await openEqub(page, "E2E Family Equb");
  await shot(page, "equb-management/open-equb-invite-and-order.png");
});

test("Solana Equb on devnet", async ({ page }) => {
  await signIn(page);
  await openEqub(page, "Bole Devnet Circle");
  await shot(page, "solana/solana-equb-round2-devnet.png");
  await page.locator("#contribute").screenshot({ path: `${DIR}/solana/solana-round-progress.png` });
  await page.getByRole("heading", { name: "Payout schedule" }).locator("xpath=ancestor::div[contains(@class,'card')][1]").screenshot({ path: `${DIR}/solana/solana-payout-confirmed.png` });
  await page.goto("/settings");
  await settle(page);
  await page.locator("#wallet").screenshot({ path: `${DIR}/solana/wallet-verified.png` });
});

test("ETB Equb + Chapa checkout page", async ({ page }) => {
  await signIn(page);
  await openEqub(page, "Merkato Traders Equb");
  await shot(page, "payments/etb-equb-dashboard.png");
  await page.getByRole("link", { name: /with Chapa/ }).click();
  await expect(page.getByRole("heading", { name: "Pay contribution" })).toBeVisible();
  await settle(page);
  await shot(page, "payments/contribution-checkout.png");
});

test("AI assistant", async ({ page }) => {
  await signIn(page);
  await page.goto("/assistant");
  await settle(page);
  await shot(page, "ai-assistant/ai-assistant-page.png", false);
  await openEqub(page, "Merkato Traders Equb");
  await page.getByTestId("ai-summary").getByText(/AI ·|Rule-based/).waitFor();
  await page.getByTestId("ai-summary").screenshot({ path: `${DIR}/ai-assistant/equb-summary-card.png` });
});

test("mobile app views", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await signIn(page);
  await page.goto("/dashboard");
  await settle(page);
  await shot(page, "mobile/dashboard-mobile.png", false);
  await openEqub(page, "Bole Devnet Circle");
  await shot(page, "mobile/solana-equb-mobile.png", false);
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.waitForTimeout(400);
  await shot(page, "mobile/navigation-mobile.png", false);
  await ctx.close();
});

test("Solana Explorer: payout transaction (external, devnet)", async ({ browser }) => {
  const ev = await import("../../docs/evidence/solana-demo-devnet.json", { with: { type: "json" } });
  const payout = (ev.default.steps as { name: string; signature: string; explorer: string }[]).find((s) => s.name.startsWith("release_payout"));
  test.skip(!payout, "no payout in evidence");
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await ctx.newPage();
  await page.goto(payout!.explorer, { waitUntil: "domcontentloaded" });
  await page.getByText(/Success|Finalized|Confirmed/i).first().waitFor({ timeout: 60_000 });
  await page.waitForTimeout(3000);
  await shot(page, "solana/solana-explorer-payout-tx.png", false);
  await ctx.close();
});
