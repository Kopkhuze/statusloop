import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

// Load DATABASE_URL for database tests; CI sets it directly.
if (existsSync(".env")) {
  process.loadEnvFile(".env");
}

export default defineConfig({
  test: {
    // Database tests that sign people up hash passwords, which can take a
    // few seconds each on a busy machine.
    testTimeout: 20_000,
  },
  // Match the "@/*" path alias in tsconfig.json.
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
});
