/**
 * Browser E2E against the running app with a real Clerk session and the real
 * database. Covers navigation, Equb creation/join, authorization and API guards.
 */
import { expect, test } from "@playwright/test";
import { setupClerkTestingToken } from "@clerk/testing/playwright";
import { signIn, verifyTestWallet } from "./helpers";

test("landing page is fully rebranded (no Velzon)", async ({ browser }) => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Traditional savings");
  expect((await page.content()).toLowerCase()).not.toContain("velzon");
  await expect(page.getByRole("link", { name: /Create an Equb/ }).first()).toBeVisible();
  await ctx.close();
});

test("protected pages redirect signed-out visitors to sign-in", async ({ browser }) => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await setupClerkTestingToken({ page });
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/sign-in/);
  await ctx.close();
});

test("APIs reject unauthenticated requests; removed Chapa routes are gone", async ({ playwright, baseURL }) => {
  const api = await playwright.request.newContext({ baseURL });
  for (const path of ["/api/ai/summary", "/api/ai/chat", "/api/solana/sync", "/api/wallet/challenge", "/api/wallet/verify"]) {
    const res = await api.post(path, { data: {} });
    expect(res.status(), path).toBe(401);
  }
  // Chapa was removed: its endpoints must no longer exist.
  expect((await api.post("/api/payments/chapa/webhook", { data: {} })).status()).toBe(404);
  await api.dispose();
});

test("every sidebar link renders a page heading", async ({ page }) => {
  await signIn(page, "e2e");
  await page.goto("/dashboard");
  const links = ["Overview", "My Equbs", "Create Equb", "Join Equb", "Transactions", "AI Assistant", "Notifications", "Settings"];
  for (const name of links) {
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name, exact: true }).click();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  }
});

test("wallet ownership is verified with a real signed nonce", async ({ page }) => {
  await signIn(page, "e2e");
  const address = await verifyTestWallet(page);
  await page.goto("/settings");
  await expect(page.getByTestId("verified-wallet")).toContainText(address.slice(0, 6));
  await expect(page.getByTestId("wallet-balances")).toBeVisible();
});

test("organizer creates a Solana Equb through the 3-step form", async ({ page }) => {
  await signIn(page, "e2e");
  await verifyTestWallet(page);
  await page.goto("/equbs/new");
  await page.getByLabel("Equb name").fill(`E2E Equb ${Date.now().toString(36)}`);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Solana escrow (EQUSD on devnet)")).toBeVisible();
  await page.getByLabel(/Contribution per member/).fill("25");
  await page.getByLabel(/Number of members/).fill("3");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("75.00 EQUSD").first()).toBeVisible(); // pot = 3 x 25
  await page.getByRole("button", { name: "Create Equb" }).click();
  await expect(page).toHaveURL(/\/equbs\/[0-9a-f-]{36}\?created=1/);
  // Next step is the organizer's wallet signing initialize_equb on Solana.
  await expect(page.getByRole("heading", { name: "Create on Solana" })).toBeVisible();
  await expect(page.getByText("Awaiting on-chain setup").first()).toBeVisible();
});

test("form validation blocks an invalid amount", async ({ page }) => {
  await signIn(page, "e2e");
  await verifyTestWallet(page); // so a missing wallet cannot be the reason Continue is disabled
  await page.goto("/equbs/new");
  await page.getByLabel("Equb name").fill("Bad amount");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel(/Contribution per member/).fill("25");
  await expect(page.getByRole("button", { name: "Continue" })).toBeEnabled();
  await page.getByLabel(/Contribution per member/).fill("12.3456789");
  await expect(page.getByRole("button", { name: "Continue" })).toBeDisabled();
});

test("unknown invite code and foreign Equb id are not found", async ({ page }) => {
  await signIn(page, "e2e");
  await page.goto("/join/ZZZZZZZZ");
  await expect(page.getByText("Invite not found")).toBeVisible();
  const res = await page.goto("/equbs/00000000-0000-4000-8000-000000000000");
  expect(res?.status()).toBe(404);
});

test("AI summary card is labelled with its source", async ({ page }) => {
  await signIn(page, "e2e");
  await page.goto("/dashboard");
  const card = page.getByTestId("ai-summary");
  await expect(card.getByText(/AI ·|Rule-based/)).toBeVisible();
});

test("AI assistant answers through the chat endpoint (real Gemini)", async ({ page }) => {
  test.skip(!process.env.GOOGLE_GENERATIVE_AI_API_KEY, "No Gemini key configured");
  test.setTimeout(180_000);
  await signIn(page, "e2e");
  await page.goto("/assistant");
  await page.getByLabel("Message").fill("How many Equbs am I in? Answer in one short sentence.");
  await page.getByRole("button", { name: "Send" }).click();
  const log = page.getByTestId("chat-log");
  // A second text bubble (the assistant's reply) must appear, with no error.
  await expect(log.locator("div.whitespace-pre-wrap")).toHaveCount(2, { timeout: 120_000 });
  await expect(page.getByText("could not answer")).toHaveCount(0);
  await expect(log.getByText("Read your Equb list")).toBeVisible(); // it used the read-only tool
});
