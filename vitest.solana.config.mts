import path from "node:path";
import { defineConfig } from "vitest/config";

/** Solana integration tests: require a local validator (see scripts/test-solana.sh). */
export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/solana/**/*.test.ts"],
    testTimeout: 120_000,
    hookTimeout: 120_000,
    reporters: ["default", "json"],
    outputFile: { json: "docs/evidence/solana-sync-test-results.json" },
  },
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
      "server-only": path.resolve(import.meta.dirname, "tests/helpers/empty.ts"),
    },
  },
});
