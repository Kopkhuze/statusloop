import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { client, db } from "@/db";
import {
  member,
  organization,
  project,
  projectMember,
  user,
} from "@/db/schema";
import { requireOrgAccess, requireProjectPermission } from "@/lib/access";
import type { OrgRole } from "@/lib/org-roles";
import { createProject } from "@/lib/projects";

const { getSession } = vi.hoisted(() => ({ getSession: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

const orgId = `projects-org-${randomUUID()}`;
const otherOrgId = `projects-other-${randomUUID()}`;
const users = {
  admin: `projects-admin-${randomUUID()}`,
  lead: `projects-lead-${randomUUID()}`,
  stakeholder: `projects-stakeholder-${randomUUID()}`,
  outsider: `projects-outsider-${randomUUID()}`,
};

function signedInAs(userId: string, activeOrganizationId = orgId) {
  getSession.mockResolvedValue({
    user: {
      id: userId,
      name: "Project Tester",
      email: `${userId}@example.com`,
    },
    session: { activeOrganizationId },
  });
}

const accessAs = async (userId: string, activeOrganizationId = orgId) => {
  signedInAs(userId, activeOrganizationId);
  return requireOrgAccess("/");
};

const notFound = { digest: expect.stringContaining("404") };

beforeAll(async () => {
  await db.insert(organization).values([
    { id: orgId, name: "Projects", slug: orgId },
    { id: otherOrgId, name: "Other", slug: otherOrgId },
  ]);
  for (const id of Object.values(users)) {
    await db
      .insert(user)
      .values({ id, name: "Project Tester", email: `${id}@example.com` });
  }
  const roles: [string, string, OrgRole][] = [
    [users.admin, orgId, "admin"],
    [users.lead, orgId, "lead"],
    [users.stakeholder, orgId, "stakeholder"],
    [users.outsider, otherOrgId, "admin"],
  ];
  for (const [userId, org, role] of roles) {
    await db
      .insert(member)
      .values({ id: randomUUID(), orgId: org, userId, role });
  }
});

afterAll(async () => {
  // Deleting the organizations deletes their projects and memberships.
  await db.delete(organization).where(eq(organization.id, orgId));
  await db.delete(organization).where(eq(organization.id, otherOrgId));
  for (const id of Object.values(users)) {
    await db.delete(user).where(eq(user.id, id));
  }
  await client.end();
});

describe("createProject", () => {
  it.each(["admin", "lead"] as const)(
    "lets an org %s create a project and makes them its lead",
    async (role) => {
      const result = await createProject(await accessAs(users[role]), {
        name: `  Website (${role})  `,
        description: "Relaunch the marketing site",
      });
      if (!result.ok) throw new Error(result.error);

      const [created] = await db
        .select()
        .from(project)
        .where(eq(project.id, result.projectId));
      expect(created).toMatchObject({
        orgId,
        name: `Website (${role})`,
        description: "Relaunch the marketing site",
        createdBy: users[role],
        archivedAt: null,
      });

      const members = await db
        .select()
        .from(projectMember)
        .where(eq(projectMember.projectId, result.projectId));
      expect(members).toEqual([
        expect.objectContaining({
          userId: users[role],
          orgId,
          projectRole: "lead",
          removedAt: null,
        }),
      ]);
    },
  );

  it("refuses a stakeholder", async () => {
    const before = await db
      .select()
      .from(project)
      .where(eq(project.orgId, orgId));
    const result = await createProject(await accessAs(users.stakeholder), {
      name: "Not allowed",
      description: "",
    });
    expect(result).toMatchObject({ ok: false, field: null });
    const after = await db
      .select()
      .from(project)
      .where(eq(project.orgId, orgId));
    expect(after).toHaveLength(before.length);
  });

  it("needs a name and stores an empty description as null", async () => {
    const access = await accessAs(users.lead);
    expect(
      await createProject(access, { name: "   ", description: "" }),
    ).toMatchObject({ ok: false, field: "name" });

    const result = await createProject(access, {
      name: "Bare",
      description: "  ",
    });
    if (!result.ok) throw new Error(result.error);
    const [created] = await db
      .select()
      .from(project)
      .where(eq(project.id, result.projectId));
    expect(created.description).toBeNull();
  });
});

describe("requireProjectPermission", () => {
  let projectId: string;

  beforeAll(async () => {
    const result = await createProject(await accessAs(users.lead), {
      name: "Access check",
      description: "",
    });
    if (!result.ok) throw new Error(result.error);
    projectId = result.projectId;
  });

  it("lets the creator view it and see drafts as its lead", async () => {
    signedInAs(users.lead);
    const access = await requireProjectPermission(projectId, "draft:view", "/");
    expect(access.projectRole).toBe("lead");
  });

  it("lets an org admin who isn't on it view it, but not its drafts", async () => {
    signedInAs(users.admin);
    const access = await requireProjectPermission(
      projectId,
      "project:view",
      "/",
    );
    expect(access.projectRole).toBeNull();
    await expect(
      requireProjectPermission(projectId, "draft:view", "/"),
    ).rejects.toMatchObject(notFound);
  });

  it("hides it from an org member who isn't on it", async () => {
    signedInAs(users.stakeholder);
    await expect(
      requireProjectPermission(projectId, "project:view", "/"),
    ).rejects.toMatchObject(notFound);
  });

  it("hides it from another organization's admin", async () => {
    signedInAs(users.outsider, otherOrgId);
    await expect(
      requireProjectPermission(projectId, "project:view", "/"),
    ).rejects.toMatchObject(notFound);
  });

  it("returns not-found for a project that doesn't exist", async () => {
    signedInAs(users.admin);
    await expect(
      requireProjectPermission("no-such-project", "project:view", "/"),
    ).rejects.toMatchObject(notFound);
  });
});
