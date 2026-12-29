import { eq } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";

import { member } from "@/db/schema";
import type { OrgRole } from "@/lib/org-roles";
import { can, orgFacts, type Action } from "@/lib/permissions";
import { continueUrl } from "@/lib/return-to";
import { requireActiveOrganization, type CurrentUser } from "@/lib/session";
import { forOrganization } from "@/lib/tenant-db";

// Loads the facts that lib/permissions.ts decides on, for the signed-in user.

export type OrgAccess = {
  user: CurrentUser;
  organizationId: string;
  orgRole: OrgRole;
  /** Queries scoped to the active organization. */
  db: ReturnType<typeof forOrganization>;
};

/**
 * The signed-in user's role in their active organization. Redirects to login,
 * or on to pick an organization if they aren't a member of the active one
 * (for example after being removed from it).
 */
export async function requireOrgAccess(returnTo: string): Promise<OrgAccess> {
  const { user, organizationId } = await requireActiveOrganization(returnTo);
  const db = forOrganization(organizationId);
  const [membership] = await db
    .select(member, eq(member.userId, user.id))
    .limit(1);
  if (!membership) {
    redirect(continueUrl(returnTo));
  }
  return { user, organizationId, orgRole: membership.role as OrgRole, db };
}

/** Whether the user may take an organization-level action. */
export function canInOrg(access: OrgAccess, action: Action): boolean {
  return can(orgFacts(access.orgRole), action);
}

/**
 * Like requireOrgAccess(), but shows the not-found page to users who may not
 * take `action`, so pages and server actions refuse them on the server.
 */
export async function requireOrgPermission(
  action: Action,
  returnTo: string,
): Promise<OrgAccess> {
  const access = await requireOrgAccess(returnTo);
  if (!canInOrg(access, action)) {
    notFound();
  }
  return access;
}
