import { asc, eq } from "drizzle-orm";

import { db } from "@/db";
import { member, organization } from "@/db/schema";
import type { OrgRole } from "@/lib/org-roles";

// The signed-in user's own memberships across all their organizations. These
// are about the user, not one company's data, so they're the one place that
// reads `member` without the tenant-scoping helper.

export type Membership = {
  organizationId: string;
  name: string;
  slug: string;
  role: OrgRole;
};

export async function listMemberships(userId: string): Promise<Membership[]> {
  const rows = await db
    .select({
      organizationId: organization.id,
      name: organization.name,
      slug: organization.slug,
      role: member.role,
    })
    .from(member)
    .innerJoin(organization, eq(organization.id, member.orgId))
    .where(eq(member.userId, userId))
    .orderBy(asc(organization.name));
  return rows as Membership[];
}

// The organization a user joined first, to start each login in.
export async function firstOrganizationId(
  userId: string,
): Promise<string | null> {
  const [first] = await db
    .select({ orgId: member.orgId })
    .from(member)
    .where(eq(member.userId, userId))
    .orderBy(asc(member.createdAt))
    .limit(1);
  return first?.orgId ?? null;
}
