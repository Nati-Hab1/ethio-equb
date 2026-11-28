import { clerkSetup } from "@clerk/testing/playwright";
import { test as setup } from "@playwright/test";

/** Obtains a Clerk Testing Token (bypasses bot protection for automated browsers only). */
setup("clerk testing token", async () => {
  await clerkSetup();
});
