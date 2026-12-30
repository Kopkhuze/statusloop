import { and, asc, eq, inArray, isNull } from "drizzle-orm";

import { db } from "@/db";
import { project, projectMember, user } from "@/db/schema";
import { canInOrg, type OrgAccess, type ProjectAccess } from "@/lib/access";
import { can, orgFacts, type Facts, type ProjectRole } from "@/lib/permissions";
import {
  maxProjectDescriptionLength,
  maxProjectNameLength,
} from "@/lib/project-limits";

export type CreateProjectResult =
  | { ok: true; projectId: string }
  | { ok: false; field: "name" | "description" | null; error: string };

/** Creates a project in the user's active organization, with them as its lead. */
export async function createProject(
  access: OrgAccess,
  input: { name: string; description: string },
): Promise<CreateProjectResult> {
  if (!canInOrg(access, "project:create")) {
    return {
      ok: false,
      field: null,
      error: "You don't have permission to create projects.",
    };
  }

  const name = input.name.trim();
  const description = input.description.trim();
  if (!name) {
    return { ok: false, field: "name", error: "Enter a project name." };
  }
  if (name.length > maxProjectNameLength) {
    return {
      ok: false,
      field: "name",
      error: `Use a name of ${maxProjectNameLength} characters or fewer.`,
    };
  }
  if (description.length > maxProjectDescriptionLength) {
    return {
      ok: false,
      field: "description",
      error: `Use a description of ${maxProjectDescriptionLength} characters or fewer.`,
    };
  }

  const projectId = await access.db.transaction(async (tx) => {
    const [created] = await tx
      .insert(project, {
        name,
        description: description || null,
        createdBy: access.user.id,
      })
      .returning({ id: project.id });
    await tx.insert(projectMember, {
      projectId: created.id,
      userId: access.user.id,
      projectRole: "lead",
    });
    return created.id;
  });
  return { ok: true, projectId };
}

export type ProjectListItem = {
  id: string;
  name: string;
  description: string | null;
  /** The user's role on it, or "admin" for an org admin who isn't on it. */
  role: ProjectRole | "admin";
  archived: boolean;
};

/**
 * The active organization's projects the user can see: the ones they're an
 * active member of, or every project for an org admin.
 */
export async function listProjects(
  access: OrgAccess,
  options: { includeArchived?: boolean } = {},
): Promise<ProjectListItem[]> {
  const memberships = await access.db.select(
    projectMember,
    and(
      eq(projectMember.userId, access.user.id),
      isNull(projectMember.removedAt),
    ),
  );
  const roles = new Map(
    memberships.map((m) => [m.projectId, m.projectRole as ProjectRole]),
  );

  // Org admins may view projects they aren't on, so they see them all.
  const seesAll = can(orgFacts(access.orgRole), "project:view");
  if (!seesAll && roles.size === 0) {
    return [];
  }
  const projects = await access.db
    .select(
      project,
      and(
        seesAll ? undefined : inArray(project.id, [...roles.keys()]),
        options.includeArchived ? undefined : isNull(project.archivedAt),
      ),
    )
    .orderBy(asc(project.name));

  return projects
    .map((p) => ({
      id: p.id,
      name: p.name,
      description: p.description,
      role: roles.get(p.id) ?? ("admin" as const),
      archived: p.archivedAt !== null,
    }))
    .filter((p) => can(projectFacts(access, p), "project:view"));
}

export type ProjectMemberItem = {
  userId: string;
  name: string;
  projectRole: ProjectRole;
};

/** A project's active members, leads first. */
export async function listProjectMembers(
  access: OrgAccess,
  projectId: string,
): Promise<ProjectMemberItem[]> {
  const memberships = await access.db.select(
    projectMember,
    and(
      eq(projectMember.projectId, projectId),
      isNull(projectMember.removedAt),
    ),
  );
  if (memberships.length === 0) {
    return [];
  }
  // Names of people already found on this organization's project.
  const people = await db
    .select({ id: user.id, name: user.name })
    .from(user)
    .where(
      inArray(
        user.id,
        memberships.map((m) => m.userId),
      ),
    );
  const names = new Map(people.map((p) => [p.id, p.name]));
  return memberships
    .map((m) => ({
      userId: m.userId,
      name: names.get(m.userId) ?? "Unknown",
      projectRole: m.projectRole as ProjectRole,
    }))
    .sort(
      (a, b) =>
        Number(b.projectRole === "lead") - Number(a.projectRole === "lead") ||
        a.name.localeCompare(b.name),
    );
}

const projectFacts = (
  access: OrgAccess,
  item: { role: ProjectRole | "admin" },
): Facts => ({
  orgRole: access.orgRole,
  projectRole: item.role === "admin" ? null : item.role,
  projectArchived: false,
});

/** Archives the project: it becomes read-only and drops off the list. */
export async function archiveProject(
  access: ProjectAccess,
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!can(access.facts, "project:archive")) {
    return {
      ok: false,
      error: "Only the project's leads and organization admins can archive it.",
    };
  }
  await access.db.update(
    project,
    { archivedAt: new Date() },
    and(eq(project.id, access.project.id), isNull(project.archivedAt)),
  );
  return { ok: true };
}

export async function unarchiveProject(
  access: ProjectAccess,
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!can(access.facts, "project:unarchive")) {
    return {
      ok: false,
      error:
        "Only the project's leads and organization admins can unarchive it.",
    };
  }
  await access.db.update(
    project,
    { archivedAt: null },
    eq(project.id, access.project.id),
  );
  return { ok: true };
}
