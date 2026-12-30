import { like } from "drizzle-orm";
import { afterAll, describe, expect, it, vi } from "vitest";

import { client, db } from "@/db";
import { organization, user } from "@/db/schema";
import { auth } from "@/lib/auth";
import { seed, seedEmailDomain, seedLogins, seedPassword } from "@/db/seed";

vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => undefined, set: () => {} }),
}));

// The test leaves a fresh copy of the sample data, as npm run db:seed would.
afterAll(async () => {
  await client.end();
});

const seededOrgs = () =>
  db.select().from(organization).where(like(organization.slug, "seed-%"));
const seededUsers = () =>
  db
    .select()
    .from(user)
    .where(like(user.email, `%@${seedEmailDomain}`));

describe("seed", () => {
  it("can run twice and leaves one copy, with every login working", async () => {
    await seed();
    await seed();
    expect(await seededOrgs()).toHaveLength(2);
    expect(await seededUsers()).toHaveLength(seedLogins.length);

    for (const login of seedLogins) {
      const result = await auth.api.signInEmail({
        body: { email: login.email, password: seedPassword },
      });
      expect(result.user.name).toBe(login.name);
    }
  }, 120_000);

  it("refuses to run in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    try {
      await expect(seed()).rejects.toThrow("NODE_ENV is production");
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
