import { and, eq } from "drizzle-orm";
import { headers } from "next/headers";

import { db } from "@/db";
import { member } from "@/db/schema";
import { forOrganization, TenantScopeError } from "@/db/scoped";
import { auth } from "@/lib/auth";

// All company data is read and written through this module, so every query
// is limited to one organization. See "Company data" in the README.

export {
  forOrganization,
  TenantScopeError,
  type OrgTable,
  type ScopedQueries,
  type ScopedSelect,
} from "@/db/scoped";

/**
 * Query functions limited to the active organization of the signed-in user.
 * Throws a TenantScopeError when there's no session, no active organization,
 * or the user is no longer a member of it.
 */
export async function tenantDb() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    throw new TenantScopeError("Not signed in.");
  }
  const orgId = session.session.activeOrganizationId;
  if (!orgId) {
    throw new TenantScopeError("No active organization.");
  }
  const [membership] = await db
    .select({ id: member.id })
    .from(member)
    .where(and(eq(member.orgId, orgId), eq(member.userId, session.user.id)))
    .limit(1);
  if (!membership) {
    throw new TenantScopeError("Not a member of the active organization.");
  }
  return forOrganization(orgId);
}
