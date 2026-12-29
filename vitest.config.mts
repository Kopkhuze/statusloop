import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

// Load DATABASE_URL for database tests; CI sets it directly.
if (existsSync(".env")) {
  process.loadEnvFile(".env");
}

export default defineConfig({
  // Match the "@/*" path alias in tsconfig.json.
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
});
