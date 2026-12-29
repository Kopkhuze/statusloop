import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { client, db } from "@/db";
import { member, organization, user } from "@/db/schema";
import { canInOrg, requireOrgAccess, requireOrgPermission } from "@/lib/access";
import type { OrgRole } from "@/lib/org-roles";

const { getSession } = vi.hoisted(() => ({ getSession: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

const orgId = `access-org-${randomUUID()}`;
const otherOrgId = `access-other-${randomUUID()}`;
const users: Record<OrgRole, string> = {
  admin: `access-admin-${randomUUID()}`,
  lead: `access-lead-${randomUUID()}`,
  stakeholder: `access-stakeholder-${randomUUID()}`,
};

function signedInAs(userId: string, activeOrganizationId = orgId) {
  getSession.mockResolvedValue({
    user: { id: userId, name: "Access Tester", email: `${userId}@example.com` },
    session: { activeOrganizationId },
  });
}

beforeAll(async () => {
  await db.insert(organization).values([
    { id: orgId, name: "Access", slug: orgId },
    { id: otherOrgId, name: "Other", slug: otherOrgId },
  ]);
  for (const [role, id] of Object.entries(users)) {
    await db
      .insert(user)
      .values({ id, name: "Access Tester", email: `${id}@example.com` });
    await db
      .insert(member)
      .values({ id: randomUUID(), orgId, userId: id, role });
  }
});

afterAll(async () => {
  await db.delete(organization).where(eq(organization.id, orgId));
  await db.delete(organization).where(eq(organization.id, otherOrgId));
  for (const id of Object.values(users)) {
    await db.delete(user).where(eq(user.id, id));
  }
  await client.end();
});

describe("requireOrgAccess", () => {
  it.each(Object.entries(users))(
    "loads the %s's role in the active organization",
    async (role, userId) => {
      signedInAs(userId);
      const access = await requireOrgAccess("/");
      expect(access).toMatchObject({ organizationId: orgId, orgRole: role });
      expect(access.db.orgId).toBe(orgId);
    },
  );

  it("sends someone who isn't a member of the active organization to pick another", async () => {
    signedInAs(users.admin, otherOrgId);
    await expect(requireOrgAccess("/settings")).rejects.toMatchObject({
      digest: expect.stringContaining("/onboarding/continue?next=%2Fsettings"),
    });
  });
});

describe("requireOrgPermission", () => {
  it("lets an admin manage members", async () => {
    signedInAs(users.admin);
    const access = await requireOrgPermission("org:manage-members", "/");
    expect(access.orgRole).toBe("admin");
  });

  it.each(["lead", "stakeholder"] as const)(
    "shows the %s the not-found page for managing members",
    async (role) => {
      signedInAs(users[role]);
      await expect(
        requireOrgPermission("org:manage-members", "/"),
      ).rejects.toMatchObject({ digest: expect.stringContaining("404") });
    },
  );
});

describe("canInOrg", () => {
  it("lets admins and leads create projects, not stakeholders", async () => {
    const results: Record<string, boolean> = {};
    for (const [role, userId] of Object.entries(users)) {
      signedInAs(userId);
      results[role] = canInOrg(await requireOrgAccess("/"), "project:create");
    }
    expect(results).toEqual({ admin: true, lead: true, stakeholder: false });
  });
});
