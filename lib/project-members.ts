import { and, eq, inArray, isNull, type SQL } from "drizzle-orm";

import { db } from "@/db";
import { member, projectMember, user } from "@/db/schema";
import type { ProjectAccess } from "@/lib/access";
import type { OrgRole } from "@/lib/org-roles";
import {
  can,
  canBeProjectLead,
  projectRoleNames,
  type ProjectRole,
} from "@/lib/permissions";

type Result = { ok: true } | { ok: false; error: string };

const notAllowed: Result = {
  ok: false,
  error:
    "Only the project's leads and organization admins can change its members.",
};

export type AddableMember = {
  userId: string;
  name: string;
  email: string;
  /** Whether their org role allows them to be a project lead. */
  canLead: boolean;
};

/** Organization members who aren't active members of the project. */
export async function listAddableMembers(
  access: ProjectAccess,
): Promise<AddableMember[]> {
  if (!can(access.facts, "project:manage-members")) {
    return [];
  }
  const [orgMembers, active] = await Promise.all([
    access.db.select(member),
    access.db.select(
      projectMember,
      and(
        eq(projectMember.projectId, access.project.id),
        isNull(projectMember.removedAt),
      ),
    ),
  ]);
  const onProject = new Set(active.map((m) => m.userId));
  const candidates = orgMembers.filter((m) => !onProject.has(m.userId));
  if (candidates.length === 0) {
    return [];
  }
  // Names of this organization's members.
  const people = await db
    .select({ id: user.id, name: user.name, email: user.email })
    .from(user)
    .where(
      inArray(
        user.id,
        candidates.map((m) => m.userId),
      ),
    );
  const byId = new Map(people.map((p) => [p.id, p]));
  return candidates
    .map((m) => ({
      userId: m.userId,
      name: byId.get(m.userId)?.name ?? "Unknown",
      email: byId.get(m.userId)?.email ?? "",
      canLead: canBeProjectLead(m.role as OrgRole),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Adds an organization member to the project with `role`. Someone removed
 * earlier gets their old row back with the new role.
 */
export async function addProjectMember(
  access: ProjectAccess,
  userId: string,
  role: string,
): Promise<Result> {
  if (!can(access.facts, "project:manage-members")) {
    return notAllowed;
  }
  if (!projectRoleNames.includes(role as ProjectRole)) {
    return { ok: false, error: "Choose lead or stakeholder." };
  }
  const projectId = access.project.id;

  return access.db.transaction(async (tx) => {
    const [orgMembership] = await tx.select(member, eq(member.userId, userId));
    if (!orgMembership) {
      return { ok: false, error: "That person isn't in this organization." };
    }
    if (role === "lead" && !canBeProjectLead(orgMembership.role as OrgRole)) {
      return {
        ok: false,
        error: "Only organization admins and leads can be project leads.",
      };
    }

    const where = and(
      eq(projectMember.projectId, projectId),
      eq(projectMember.userId, userId),
    );
    const [existing] = await tx.select(projectMember, where);
    if (existing && existing.removedAt === null) {
      return { ok: false, error: "They're already on this project." };
    }
    if (existing) {
      await tx.update(
        projectMember,
        { projectRole: role, removedAt: null, addedAt: new Date() },
        where,
      );
    } else {
      await tx.insert(projectMember, { projectId, userId, projectRole: role });
    }
    return { ok: true };
  });
}

/**
 * Removes someone from the project: they lose access, and their past
 * responses are kept. The project always keeps at least one active lead.
 */
export async function removeProjectMember(
  access: ProjectAccess,
  userId: string,
): Promise<Result> {
  if (!can(access.facts, "project:manage-members")) {
    return notAllowed;
  }
  const projectId = access.project.id;
  const active = (where?: SQL) =>
    and(
      eq(projectMember.projectId, projectId),
      isNull(projectMember.removedAt),
      where,
    );

  return access.db.transaction(async (tx) => {
    await tx.lockOrganization();
    const [target] = await tx.select(
      projectMember,
      active(eq(projectMember.userId, userId)),
    );
    if (!target) {
      return { ok: false, error: "They're not on this project." };
    }
    if (target.projectRole === "lead") {
      const leads = await tx.select(
        projectMember,
        active(eq(projectMember.projectRole, "lead")),
      );
      if (leads.length <= 1) {
        return {
          ok: false,
          error: "A project needs at least one lead. Add another lead first.",
        };
      }
    }
    await tx.update(
      projectMember,
      { removedAt: new Date() },
      active(eq(projectMember.userId, userId)),
    );
    return { ok: true };
  });
}
