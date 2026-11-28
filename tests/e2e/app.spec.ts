/**
 * Browser E2E against the running app with a real Clerk session and the real
 * database. Covers navigation, Equb creation/join, authorization and API guards.
 */
import { expect, test } from "@playwright/test";
import { setupClerkTestingToken } from "@clerk/testing/playwright";
import { signIn } from "./helpers";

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

test("APIs reject unauthenticated and forged requests", async ({ playwright, baseURL }) => {
  const api = await playwright.request.newContext({ baseURL });
  for (const path of ["/api/ai/summary", "/api/solana/sync", "/api/payments/chapa/initialize", "/api/wallet/challenge"]) {
    const res = await api.post(path, { data: {} });
    expect(res.status(), path).toBe(401);
  }
  const hook = await api.post("/api/payments/chapa/webhook", {
    data: JSON.stringify({ event: "charge.success", tx_ref: "eq-forged-0000000000" }),
    headers: { "content-type": "application/json", "x-chapa-signature": "deadbeef" },
  });
  expect(hook.status()).toBe(401);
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

test("organizer creates an ETB Equb through the 3-step form", async ({ page }) => {
  await signIn(page, "e2e");
  await page.goto("/equbs/new");
  await page.getByLabel("Equb name").fill(`E2E Equb ${Date.now().toString(36)}`);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByText("Ethiopian Birr via Chapa").click();
  await page.getByLabel(/Contribution per member/).fill("750");
  await page.getByLabel(/Number of members/).fill("3");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("2,250.00 ETB").first()).toBeVisible(); // pot = 3 x 750
  await page.getByRole("button", { name: "Create Equb" }).click();
  await expect(page).toHaveURL(/\/equbs\/[0-9a-f-]{36}\?created=1/);
  await expect(page.getByTestId("invite-code")).toHaveText(/^[A-Z0-9]{8}$/);
});

test("form validation blocks an invalid amount", async ({ page }) => {
  await signIn(page, "e2e");
  await page.goto("/equbs/new");
  await page.getByLabel("Equb name").fill("Bad amount");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByText("Ethiopian Birr via Chapa").click();
  await page.getByLabel(/Contribution per member/).fill("12.345");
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
