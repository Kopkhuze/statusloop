import { existsSync } from "node:fs";

import { defineConfig } from "vitest/config";

// Load DATABASE_URL for database tests; CI sets it directly.
if (existsSync(".env")) {
  process.loadEnvFile(".env");
}

export default defineConfig({});
