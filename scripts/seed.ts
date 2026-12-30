// Fills the local database with sample data: npm run db:seed
import { existsSync } from "node:fs";

if (existsSync(".env")) {
  process.loadEnvFile(".env");
}

const { client } = await import("../db/index");
const { seed, seedLogins, seedPassword } = await import("../db/seed");

try {
  await seed();
  console.log("Seeded. Log in as any of these, password:", seedPassword);
  for (const login of seedLogins) {
    console.log(`  ${login.email.padEnd(32)} ${login.name}`);
  }
} finally {
  await client.end();
}
