import { randomUUID } from "node:crypto";

import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { client, db } from "@/db";
import {
  member,
  organization,
  project,
  projectMember,
  user,
} from "@/db/schema";
import { requireOrgAccess } from "@/lib/access";
import type { OrgRole } from "@/lib/org-roles";
import { listProjectMembers, listProjects } from "@/lib/projects";

const { getSession } = vi.hoisted(() => ({ getSession: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

const tag = randomUUID().slice(0, 8);
const orgId = `list-org-${tag}`;
const otherOrgId = `list-other-${tag}`;
const people = {
  admin: { id: `list-admin-${tag}`, name: "Ada Admin" },
  lead: { id: `list-lead-${tag}`, name: "Lee Lead" },
  stakeholder: { id: `list-stakeholder-${tag}`, name: "Sid Stakeholder" },
  bystander: { id: `list-bystander-${tag}`, name: "Bea Bystander" },
  outsider: { id: `list-outsider-${tag}`, name: "Otto Outsider" },
};
const projects = {
  apollo: `list-apollo-${tag}`,
  borealis: `list-borealis-${tag}`,
  cosmos: `list-cosmos-${tag}`,
  theirs: `list-theirs-${tag}`,
};

const accessAs = async (userId: string, activeOrganizationId = orgId) => {
  getSession.mockResolvedValue({
    user: { id: userId, name: "List Tester", email: `${userId}@example.com` },
    session: { activeOrganizationId },
  });
  return requireOrgAccess("/");
};

beforeAll(async () => {
  await db.insert(organization).values([
    { id: orgId, name: "List", slug: orgId },
    { id: otherOrgId, name: "Other", slug: otherOrgId },
  ]);
  await db.insert(user).values(
    Object.values(people).map((p) => ({
      ...p,
      email: `${p.id}@example.com`,
    })),
  );
  const roles: [string, string, OrgRole][] = [
    [people.admin.id, orgId, "admin"],
    [people.lead.id, orgId, "lead"],
    [people.stakeholder.id, orgId, "stakeholder"],
    [people.bystander.id, orgId, "stakeholder"],
    [people.outsider.id, otherOrgId, "admin"],
  ];
  await db.insert(member).values(
    roles.map(([userId, org, role]) => ({
      id: randomUUID(),
      orgId: org,
      userId,
      role,
    })),
  );

  const newProject = (id: string, name: string, org = orgId) => ({
    id,
    orgId: org,
    name,
    createdBy: org === orgId ? people.lead.id : people.outsider.id,
  });
  await db
    .insert(project)
    .values([
      newProject(projects.apollo, "Apollo"),
      newProject(projects.borealis, "Borealis"),
      newProject(projects.cosmos, "Cosmos"),
      newProject(projects.theirs, "Theirs", otherOrgId),
    ]);

  await db.insert(projectMember).values([
    // Apollo: Lee leads, Sid is a stakeholder.
    {
      projectId: projects.apollo,
      userId: people.lead.id,
      orgId,
      projectRole: "lead",
    },
    {
      projectId: projects.apollo,
      userId: people.stakeholder.id,
      orgId,
      projectRole: "stakeholder",
    },
    // Borealis: Sid was a stakeholder but was removed; Ada leads.
    {
      projectId: projects.borealis,
      userId: people.admin.id,
      orgId,
      projectRole: "lead",
    },
    {
      projectId: projects.borealis,
      userId: people.stakeholder.id,
      orgId,
      projectRole: "stakeholder",
      removedAt: new Date(),
    },
    // Cosmos: Lee leads.
    {
      projectId: projects.cosmos,
      userId: people.lead.id,
      orgId,
      projectRole: "lead",
    },
    // Theirs, in the other organization: Otto leads, and Sid is on it there
    // too (as if they once belonged to both organizations).
    {
      projectId: projects.theirs,
      userId: people.outsider.id,
      orgId: otherOrgId,
      projectRole: "lead",
    },
    {
      projectId: projects.theirs,
      userId: people.stakeholder.id,
      orgId: otherOrgId,
      projectRole: "stakeholder",
    },
  ]);
});

afterAll(async () => {
  await db.delete(organization).where(eq(organization.id, orgId));
  await db.delete(organization).where(eq(organization.id, otherOrgId));
  for (const { id } of Object.values(people)) {
    await db.delete(user).where(eq(user.id, id));
  }
  await client.end();
});

const summary = async (userId: string, activeOrganizationId = orgId) =>
  (await listProjects(await accessAs(userId, activeOrganizationId))).map(
    (p) => `${p.name}:${p.role}`,
  );

describe("listProjects", () => {
  it("shows an org admin every project in the org, with their role", async () => {
    expect(await summary(people.admin.id)).toEqual([
      "Apollo:admin",
      "Borealis:lead",
      "Cosmos:admin",
    ]);
  });

  it("shows a lead only the projects they're on", async () => {
    expect(await summary(people.lead.id)).toEqual([
      "Apollo:lead",
      "Cosmos:lead",
    ]);
  });

  it("leaves out projects a stakeholder was removed from, and other orgs' projects", async () => {
    expect(await summary(people.stakeholder.id)).toEqual([
      "Apollo:stakeholder",
    ]);
  });

  it("shows nothing to someone who isn't on any project", async () => {
    expect(await summary(people.bystander.id)).toEqual([]);
  });

  it("shows another organization's admin only their own organization", async () => {
    expect(await summary(people.outsider.id, otherOrgId)).toEqual([
      "Theirs:lead",
    ]);
  });
});

describe("listProjectMembers", () => {
  it("lists active members, leads first", async () => {
    const access = await accessAs(people.admin.id);
    const members = await listProjectMembers(access, projects.apollo);
    expect(members).toEqual([
      { userId: people.lead.id, name: "Lee Lead", projectRole: "lead" },
      {
        userId: people.stakeholder.id,
        name: "Sid Stakeholder",
        projectRole: "stakeholder",
      },
    ]);
  });

  it("leaves out removed members", async () => {
    const access = await accessAs(people.admin.id);
    expect(
      (await listProjectMembers(access, projects.borealis)).map((m) => m.name),
    ).toEqual(["Ada Admin"]);
  });

  it("finds nothing for another organization's project", async () => {
    const access = await accessAs(people.admin.id);
    expect(await listProjectMembers(access, projects.theirs)).toEqual([]);
    // The rows are really there, just in the other organization.
    const theirRows = await db
      .select()
      .from(projectMember)
      .where(and(eq(projectMember.projectId, projects.theirs)));
    expect(theirRows).toHaveLength(2);
  });
});
