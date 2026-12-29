import { existsSync } from "node:fs";

import { defineConfig } from "drizzle-kit";

// drizzle-kit doesn't read .env itself; CI sets DATABASE_URL directly.
if (existsSync(".env")) {
  process.loadEnvFile(".env");
}

export default defineConfig({
  dialect: "postgresql",
  schema: "./db/schema.ts",
  out: "./drizzle",
  dbCredentials: {
    url: process.env.DATABASE_URL!,
  },
});
