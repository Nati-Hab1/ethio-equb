import { defineConfig } from "vitest/config";

// Runs inside `anchor test` (validator + deployed program provided by Anchor).
export default defineConfig({
  test: {
    root: import.meta.dirname,
    include: ["tests/**/*.test.ts"],
    testTimeout: 60_000,
    hookTimeout: 120_000,
    fileParallelism: false,
    sequence: { concurrent: false },
    reporters: ["default", "json"],
    outputFile: { json: "../docs/evidence/anchor-test-results.json" },
  },
});
