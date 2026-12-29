import { randomUUID } from "node:crypto";

import { and, eq } from "drizzle-orm";
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { client, db } from "@/db";
import {
  member,
  organization,
  project,
  projectMember,
  user,
} from "@/db/schema";
import { requireOrgAccess } from "@/lib/access";
import { changeMemberRole, listMembers, removeMember } from "@/lib/members";
import type { OrgRole } from "@/lib/org-roles";

const { getSession } = vi.hoisted(() => ({ getSession: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

// Fresh fixtures for every test: one organization with an admin, a lead and a
// stakeholder (who is on a project), and a second organization.
let tag: string;
let orgId: string;
let otherOrgId: string;
let ids: Record<"admin" | "lead" | "stakeholder" | "outsider", string>;
let memberIds: Record<keyof typeof ids, string>;
let projectId: string;

const accessAs = async (userId: string, activeOrganizationId = orgId) => {
  getSession.mockResolvedValue({
    user: { id: userId, name: "Member Tester", email: `${userId}@example.com` },
    session: { activeOrganizationId },
  });
  return requireOrgAccess("/");
};

const roleOf = async (memberId: string) =>
  (await db.select().from(member).where(eq(member.id, memberId)))[0]?.role;

async function addMember(key: keyof typeof ids, role: OrgRole, org = orgId) {
  ids[key] = `members-${key}-${tag}`;
  memberIds[key] = `member-${key}-${tag}`;
  await db.insert(user).values({
    id: ids[key],
    name: `${key[0].toUpperCase()}${key.slice(1)} Person`,
    email: `${ids[key]}@example.com`,
  });
  await db
    .insert(member)
    .values({ id: memberIds[key], orgId: org, userId: ids[key], role });
}

beforeEach(async () => {
  tag = randomUUID().slice(0, 8);
  orgId = `members-org-${tag}`;
  otherOrgId = `members-other-${tag}`;
  ids = {} as typeof ids;
  memberIds = {} as typeof memberIds;
  await db.insert(organization).values([
    { id: orgId, name: "Members", slug: orgId },
    { id: otherOrgId, name: "Other", slug: otherOrgId },
  ]);
  await addMember("admin", "admin");
  await addMember("lead", "lead");
  await addMember("stakeholder", "stakeholder");
  await addMember("outsider", "admin", otherOrgId);

  projectId = `members-project-${tag}`;
  await db
    .insert(project)
    .values({ id: projectId, orgId, name: "P", createdBy: ids.lead });
  await db.insert(projectMember).values([
    { projectId, userId: ids.lead, orgId, projectRole: "lead" },
    { projectId, userId: ids.stakeholder, orgId, projectRole: "stakeholder" },
  ]);
});

afterEach(async () => {
  await db.delete(organization).where(eq(organization.id, orgId));
  await db.delete(organization).where(eq(organization.id, otherOrgId));
  for (const id of Object.values(ids)) {
    await db.delete(user).where(eq(user.id, id));
  }
});

afterAll(async () => {
  await client.end();
});

describe("listMembers", () => {
  it("lists every member with name, email, role and join date", async () => {
    const members = await listMembers(await accessAs(ids.admin));
    expect(members.map((m) => [m.name, m.role])).toEqual([
      ["Admin Person", "admin"],
      ["Lead Person", "lead"],
      ["Stakeholder Person", "stakeholder"],
    ]);
    expect(members[0].email).toBe(`${ids.admin}@example.com`);
    expect(members[0].joinedAt).toBeInstanceOf(Date);
  });

  it.each(["lead", "stakeholder"] as const)("refuses a %s", async (role) => {
    await expect(listMembers(await accessAs(ids[role]))).rejects.toThrow(
      "Only organization admins",
    );
  });
});

describe("changeMemberRole", () => {
  it("lets an admin change someone's role", async () => {
    const access = await accessAs(ids.admin);
    expect(
      await changeMemberRole(access, memberIds.lead, "stakeholder"),
    ).toEqual({
      ok: true,
    });
    expect(await roleOf(memberIds.lead)).toBe("stakeholder");
  });

  it.each(["lead", "stakeholder"] as const)("refuses a %s", async (role) => {
    const result = await changeMemberRole(
      await accessAs(ids[role]),
      memberIds[role],
      "admin",
    );
    expect(result).toMatchObject({ ok: false });
    expect(await roleOf(memberIds[role])).toBe(role);
  });

  it("refuses roles other than admin, lead and stakeholder", async () => {
    const access = await accessAs(ids.admin);
    for (const role of ["owner", "member", ""]) {
      expect(
        await changeMemberRole(access, memberIds.lead, role),
      ).toMatchObject({
        ok: false,
      });
    }
    expect(await roleOf(memberIds.lead)).toBe("lead");
  });

  it("won't demote the last admin, even themselves", async () => {
    const access = await accessAs(ids.admin);
    expect(
      await changeMemberRole(access, memberIds.admin, "lead"),
    ).toMatchObject({
      ok: false,
      error: expect.stringContaining("at least one admin"),
    });
    expect(await roleOf(memberIds.admin)).toBe("admin");
  });

  it("demotes an admin when another admin remains", async () => {
    const access = await accessAs(ids.admin);
    await changeMemberRole(access, memberIds.lead, "admin");
    expect(await changeMemberRole(access, memberIds.admin, "lead")).toEqual({
      ok: true,
    });
    // Now the former lead is the only admin.
    expect(
      await changeMemberRole(
        await accessAs(ids.lead),
        memberIds.lead,
        "stakeholder",
      ),
    ).toMatchObject({ ok: false });
  });

  it("keeps one admin when two admins demote each other at once", async () => {
    await changeMemberRole(await accessAs(ids.admin), memberIds.lead, "admin");
    const asAdmin = await accessAs(ids.admin);
    const asLead = await accessAs(ids.lead);

    const results = await Promise.all([
      changeMemberRole(asAdmin, memberIds.lead, "stakeholder"),
      changeMemberRole(asLead, memberIds.admin, "stakeholder"),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    const admins = await db
      .select()
      .from(member)
      .where(and(eq(member.orgId, orgId), eq(member.role, "admin")));
    expect(admins).toHaveLength(1);
  });

  it("can't touch another organization's members", async () => {
    const result = await changeMemberRole(
      await accessAs(ids.admin),
      memberIds.outsider,
      "stakeholder",
    );
    expect(result).toEqual({ ok: false, error: "That member wasn't found." });
    expect(await roleOf(memberIds.outsider)).toBe("admin");
  });
});

describe("removeMember", () => {
  it("removes a member, ends their project memberships and cuts off access", async () => {
    const result = await removeMember(
      await accessAs(ids.admin),
      memberIds.stakeholder,
    );
    expect(result).toEqual({ ok: true, removedSelf: false });
    expect(await roleOf(memberIds.stakeholder)).toBeUndefined();

    const [onProject] = await db
      .select()
      .from(projectMember)
      .where(
        and(
          eq(projectMember.projectId, projectId),
          eq(projectMember.userId, ids.stakeholder),
        ),
      );
    expect(onProject.removedAt).toBeInstanceOf(Date);

    await expect(accessAs(ids.stakeholder)).rejects.toMatchObject({
      digest: expect.stringContaining("/onboarding/continue"),
    });
  });

  it.each(["lead", "stakeholder"] as const)("refuses a %s", async (role) => {
    const result = await removeMember(
      await accessAs(ids[role]),
      memberIds.admin,
    );
    expect(result).toMatchObject({ ok: false });
    expect(await roleOf(memberIds.admin)).toBe("admin");
  });

  it("won't remove the last admin, even themselves", async () => {
    const result = await removeMember(
      await accessAs(ids.admin),
      memberIds.admin,
    );
    expect(result).toMatchObject({
      ok: false,
      error: expect.stringContaining("at least one admin"),
    });
    expect(await roleOf(memberIds.admin)).toBe("admin");
  });

  it("lets an admin leave when another admin remains", async () => {
    const access = await accessAs(ids.admin);
    await changeMemberRole(access, memberIds.lead, "admin");
    expect(await removeMember(access, memberIds.admin)).toEqual({
      ok: true,
      removedSelf: true,
    });
  });

  it("can't remove another organization's members", async () => {
    const result = await removeMember(
      await accessAs(ids.admin),
      memberIds.outsider,
    );
    expect(result).toEqual({ ok: false, error: "That member wasn't found." });
    expect(await roleOf(memberIds.outsider)).toBe("admin");
  });
});
