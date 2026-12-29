import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { organization } from "better-auth/plugins/organization";
import { asc, eq } from "drizzle-orm";

import { db } from "@/db";
import * as schema from "@/db/schema";
import { ac, orgRoles } from "@/lib/org-roles";

// Reads BETTER_AUTH_SECRET and BETTER_AUTH_URL from the environment.
export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user: schema.user,
      session: schema.session,
      account: schema.account,
      verification: schema.verification,
      organization: schema.organization,
      member: schema.member,
      invitation: schema.invitation,
    },
  }),
  // No email in v1, so no verification or password reset.
  emailAndPassword: { enabled: true },
  databaseHooks: {
    session: {
      create: {
        // Start each login in the user's first organization.
        before: async (session) => ({
          data: {
            ...session,
            activeOrganizationId: await firstOrganizationId(session.userId),
          },
        }),
      },
    },
  },
  plugins: [
    organization({
      ac,
      roles: orgRoles,
      creatorRole: "admin",
      // Company-owned rows use the same orgId field as the app's own tables,
      // so the tenant-scoping helper works on them too.
      schema: {
        member: { fields: { organizationId: "orgId" } },
        invitation: { fields: { organizationId: "orgId" } },
      },
    }),
    // Lets server actions set the session cookie; keep it last.
    nextCookies(),
  ],
});

// Lists a user's own memberships, so it isn't scoped to one organization.
async function firstOrganizationId(userId: string): Promise<string | null> {
  const [first] = await db
    .select({ organizationId: schema.member.orgId })
    .from(schema.member)
    .where(eq(schema.member.userId, userId))
    .orderBy(asc(schema.member.createdAt))
    .limit(1);
  return first?.organizationId ?? null;
}
