import { and, eq, isNull } from "drizzle-orm";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";

import { member, project, projectMember } from "@/db/schema";
import { auth } from "@/lib/auth";
import type { OrgRole } from "@/lib/org-roles";
import {
  can,
  orgFacts,
  type Action,
  type Facts,
  type ProjectRole,
} from "@/lib/permissions";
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
  const access = await loadOrgAccess(user, organizationId);
  if (!access) {
    redirect(continueUrl(returnTo));
  }
  return access;
}

/**
 * Like requireOrgAccess(), but returns null instead of redirecting, for UI
 * that also shows on pages outside an organization (such as the top bar).
 */
export async function getOrgAccess(): Promise<OrgAccess | null> {
  const session = await auth.api.getSession({ headers: await headers() });
  const organizationId = session?.session.activeOrganizationId;
  if (!session || !organizationId) {
    return null;
  }
  const { id, name, email } = session.user;
  return loadOrgAccess({ id, name, email }, organizationId);
}

async function loadOrgAccess(
  user: CurrentUser,
  organizationId: string,
): Promise<OrgAccess | null> {
  const db = forOrganization(organizationId);
  const [membership] = await db
    .select(member, eq(member.userId, user.id))
    .limit(1);
  if (!membership) {
    return null;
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

export type ProjectAccess = OrgAccess & {
  project: typeof project.$inferSelect;
  /** Their role from an active project_member row, if any. */
  projectRole: ProjectRole | null;
  facts: Facts;
};

/**
 * The user's access to a project in their active organization, or null if
 * there's no such project there.
 */
export async function getProjectAccess(
  access: OrgAccess,
  projectId: string,
): Promise<ProjectAccess | null> {
  const [found] = await access.db
    .select(project, eq(project.id, projectId))
    .limit(1);
  if (!found) {
    return null;
  }
  const [membership] = await access.db
    .select(
      projectMember,
      and(
        eq(projectMember.projectId, projectId),
        eq(projectMember.userId, access.user.id),
        isNull(projectMember.removedAt),
      ),
    )
    .limit(1);
  const projectRole = (membership?.projectRole as ProjectRole) ?? null;
  return {
    ...access,
    project: found,
    projectRole,
    facts: {
      orgRole: access.orgRole,
      projectRole,
      projectArchived: found.archivedAt !== null,
    },
  };
}

/**
 * Loads the user's access to a project and shows the not-found page if they
 * may not take `action` on it, so a project's existence isn't revealed to
 * people who can't see it.
 */
export async function requireProjectPermission(
  projectId: string,
  action: Action,
  returnTo: string,
): Promise<ProjectAccess> {
  const access = await getProjectAccess(
    await requireOrgAccess(returnTo),
    projectId,
  );
  if (!access || !can(access.facts, action)) {
    notFound();
  }
  return access;
}
