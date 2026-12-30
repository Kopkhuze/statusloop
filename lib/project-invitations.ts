import { and, desc, eq, gt, isNull } from "drizzle-orm";

import { db } from "@/db";
import { invitation, member, project, projectMember, user } from "@/db/schema";
import { forOrganization } from "@/db/scoped";
import type { ProjectAccess } from "@/lib/access";
import { can } from "@/lib/permissions";
import { addProjectMember } from "@/lib/project-members";

// Invitations straight to a project: an org invitation with role stakeholder
// and a project_id. The app creates them itself (after checking the project
// permission) rather than through Better Auth's endpoint, which would need
// leads to hold an org-wide invitation permission. Better Auth still handles
// accepting them, and addInvitedProjectMember() runs after it does.

/** How long an invitation link works; Better Auth's default. */
export const invitationLifetimeMs = 48 * 60 * 60 * 1000;

const notAllowed = {
  ok: false,
  error: "Only the project's leads and organization admins can invite people.",
} as const;

export type InviteToProjectResult =
  | { ok: true; added: true } // already in the org, so added directly
  | { ok: true; added: false; invitationId: string }
  | { ok: false; error: string };

export async function inviteToProject(
  access: ProjectAccess,
  rawEmail: string,
): Promise<InviteToProjectResult> {
  if (!can(access.facts, "project:manage-members")) {
    return access.facts.projectArchived
      ? { ok: false, error: "This project is archived." }
      : notAllowed;
  }
  const email = rawEmail.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: "Enter a valid email address." };
  }

  // Someone already in the organization is added to the project directly.
  const [existingUser] = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.email, email))
    .limit(1);
  if (existingUser) {
    const [orgMembership] = await access.db.select(
      member,
      eq(member.userId, existingUser.id),
    );
    if (orgMembership) {
      const result = await addProjectMember(
        access,
        existingUser.id,
        "stakeholder",
      );
      return result.ok ? { ok: true, added: true } : result;
    }
  }

  const [pending] = await access.db.select(
    invitation,
    and(
      eq(invitation.email, email),
      eq(invitation.status, "pending"),
      gt(invitation.expiresAt, new Date()),
    ),
  );
  if (pending) {
    return pending.projectId === access.project.id
      ? { ok: true, added: false, invitationId: pending.id }
      : {
          ok: false,
          error: `${email} already has a pending invitation to this organization.`,
        };
  }

  const [created] = await access.db
    .insert(invitation, {
      id: crypto.randomUUID(),
      email,
      role: "stakeholder",
      status: "pending",
      expiresAt: new Date(Date.now() + invitationLifetimeMs),
      inviterId: access.user.id,
      projectId: access.project.id,
    })
    .returning({ id: invitation.id });
  return { ok: true, added: false, invitationId: created.id };
}

export type PendingProjectInvitation = {
  id: string;
  email: string;
  expiresAt: Date;
  expired: boolean;
};

export async function listPendingProjectInvitations(
  access: ProjectAccess,
): Promise<PendingProjectInvitation[]> {
  if (!can(access.facts, "project:manage-members")) {
    return [];
  }
  const rows = await access.db
    .select(
      invitation,
      and(
        eq(invitation.projectId, access.project.id),
        eq(invitation.status, "pending"),
      ),
    )
    .orderBy(desc(invitation.createdAt));
  const now = Date.now();
  return rows.map((row) => ({
    id: row.id,
    email: row.email,
    expiresAt: row.expiresAt,
    expired: row.expiresAt.getTime() < now,
  }));
}

export async function cancelProjectInvitation(
  access: ProjectAccess,
  invitationId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!can(access.facts, "project:manage-members")) {
    return notAllowed;
  }
  const canceled = await access.db
    .update(
      invitation,
      { status: "canceled" },
      and(
        eq(invitation.id, invitationId),
        eq(invitation.projectId, access.project.id),
        eq(invitation.status, "pending"),
      ),
    )
    .returning({ id: invitation.id });
  return canceled.length > 0
    ? { ok: true }
    : { ok: false, error: "That invitation wasn't found." };
}

/**
 * After someone accepts an invitation with a project, adds them to that
 * project as a stakeholder, unless it has been archived since.
 */
export async function addInvitedProjectMember(accepted: {
  organizationId: string;
  userId: string;
  projectId: string | null | undefined;
}): Promise<void> {
  if (!accepted.projectId) {
    return;
  }
  const scoped = forOrganization(accepted.organizationId);
  const [found] = await scoped.select(
    project,
    and(eq(project.id, accepted.projectId), isNull(project.archivedAt)),
  );
  if (!found) {
    return;
  }
  const where = and(
    eq(projectMember.projectId, found.id),
    eq(projectMember.userId, accepted.userId),
  );
  const [existing] = await scoped.select(projectMember, where);
  if (!existing) {
    await scoped.insert(projectMember, {
      projectId: found.id,
      userId: accepted.userId,
      projectRole: "stakeholder",
    });
  } else if (existing.removedAt) {
    await scoped.update(
      projectMember,
      { projectRole: "stakeholder", removedAt: null, addedAt: new Date() },
      where,
    );
  }
}
