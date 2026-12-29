import { randomUUID } from "node:crypto";

import { and, eq } from "drizzle-orm";
import { afterAll, describe, expect, it, vi } from "vitest";

import { client, db } from "@/db";
import { member, organization, user } from "@/db/schema";
import { auth } from "@/lib/auth";
import { orgRoleNames, orgRoles } from "@/lib/org-roles";
import { listMemberships } from "@/lib/memberships";
import { createOrganization, switchOrganization } from "@/lib/organizations";

// Better Auth's nextCookies plugin writes cookies through next/headers, which
// only works inside a request.
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined, set: () => {} }),
  headers: async () => new Headers(),
}));

const unique = () => randomUUID().slice(0, 8);
const emails: string[] = [];

// Signs up a new user and returns request headers carrying their session.
async function signUp(): Promise<{ userId: string; headers: Headers }> {
  const email = `org-test-${unique()}@example.com`;
  emails.push(email);
  const { headers, response } = await auth.api.signUpEmail({
    body: { name: "Org Tester", email, password: "correct-horse" },
    returnHeaders: true,
  });
  return { userId: response.user.id, headers: sessionHeaders(headers) };
}

async function logIn(email: string): Promise<Headers> {
  const { headers } = await auth.api.signInEmail({
    body: { email, password: "correct-horse" },
    returnHeaders: true,
  });
  return sessionHeaders(headers);
}

function sessionHeaders(responseHeaders: Headers): Headers {
  const cookie = responseHeaders
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");
  return new Headers({ cookie });
}

afterAll(async () => {
  const createdIds = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.name, "Org Tester"));
  for (const { id } of createdIds) {
    const owned = await db
      .select({ organizationId: member.orgId })
      .from(member)
      .where(eq(member.userId, id));
    for (const { organizationId } of owned) {
      await db.delete(organization).where(eq(organization.id, organizationId));
    }
    await db.delete(user).where(eq(user.id, id));
  }
  await client.end();
});

describe("org roles", () => {
  it("are exactly admin, lead and stakeholder", () => {
    expect(Object.keys(orgRoles).sort()).toEqual([...orgRoleNames].sort());
    expect(orgRoleNames).not.toContain("owner");
    expect(orgRoleNames).not.toContain("member");
  });

  it("let only admins manage members", () => {
    expect(orgRoles.admin.authorize({ member: ["update"] }).success).toBe(true);
    expect(orgRoles.lead.authorize({ member: ["update"] }).success).toBe(false);
    expect(orgRoles.stakeholder.authorize({ member: ["update"] }).success).toBe(
      false,
    );
  });

  it("let admins and leads create projects", () => {
    expect(orgRoles.admin.authorize({ project: ["create"] }).success).toBe(
      true,
    );
    expect(orgRoles.lead.authorize({ project: ["create"] }).success).toBe(true);
    expect(
      orgRoles.stakeholder.authorize({ project: ["create"] }).success,
    ).toBe(false);
  });

  it("can't be stored as owner or member", async () => {
    const { userId, headers } = await signUp();
    const result = await createOrganization(headers, {
      name: "Role Check",
      slug: `role-check-${unique()}`,
    });
    if (!result.ok) throw new Error(result.error);

    for (const role of ["owner", "member"]) {
      await expect(
        db
          .update(member)
          .set({ role })
          .where(
            and(
              eq(member.userId, userId),
              eq(member.orgId, result.organizationId),
            ),
          ),
      ).rejects.toThrow();
    }
  });
});

describe("creating an organization", () => {
  it("makes the creator its admin and activates it on their session", async () => {
    const { userId, headers } = await signUp();
    const before = await auth.api.getSession({ headers });
    expect(before?.session.activeOrganizationId).toBeNull();

    const slug = `acme-${unique()}`;
    const result = await createOrganization(headers, { name: "Acme", slug });
    expect(result).toMatchObject({ ok: true });
    if (!result.ok) return;

    const [created] = await db
      .select()
      .from(organization)
      .where(eq(organization.id, result.organizationId));
    expect(created).toMatchObject({ name: "Acme", slug });

    const memberships = await db
      .select({ role: member.role })
      .from(member)
      .where(eq(member.orgId, result.organizationId));
    expect(memberships).toEqual([{ role: "admin" }]);
    expect(
      (await db.select().from(member).where(eq(member.userId, userId))).length,
    ).toBe(1);

    const after = await auth.api.getSession({ headers });
    expect(after?.session.activeOrganizationId).toBe(result.organizationId);
  });

  it("refuses a slug that's already taken", async () => {
    const slug = `taken-${unique()}`;
    const first = await signUp();
    expect(
      await createOrganization(first.headers, { name: "First", slug }),
    ).toMatchObject({ ok: true });

    const second = await signUp();
    expect(
      await createOrganization(second.headers, { name: "Second", slug }),
    ).toEqual({
      ok: false,
      field: "slug",
      error: "That URL is already taken. Try another.",
    });
  });

  it("refuses a missing name or a badly formed slug", async () => {
    const { headers } = await signUp();
    expect(
      await createOrganization(headers, { name: "  ", slug: "fine" }),
    ).toMatchObject({ ok: false, field: "name" });
    for (const slug of ["Has Caps", "-leading", "double--hyphen", "x"]) {
      expect(
        await createOrganization(headers, { name: "Fine", slug }),
      ).toMatchObject({ ok: false, field: "slug" });
    }
  });
});

describe("logging in", () => {
  it("activates the user's first organization", async () => {
    const { headers } = await signUp();
    const result = await createOrganization(headers, {
      name: "Login Org",
      slug: `login-org-${unique()}`,
    });
    if (!result.ok) throw new Error(result.error);

    const freshSession = await logIn(emails[emails.length - 1]);
    const session = await auth.api.getSession({ headers: freshSession });
    expect(session?.session.activeOrganizationId).toBe(result.organizationId);
  });

  it("leaves a user with no organization without an active one", async () => {
    await signUp();
    const session = await auth.api.getSession({
      headers: await logIn(emails[emails.length - 1]),
    });
    expect(session?.session.activeOrganizationId).toBeNull();
  });
});

describe("switching organizations", () => {
  async function createOrThrow(headers: Headers, name: string) {
    const result = await createOrganization(headers, {
      name,
      slug: `${name.toLowerCase()}-${unique()}`,
    });
    if (!result.ok) throw new Error(result.error);
    return result.organizationId;
  }

  it("lists each of the user's organizations with their role", async () => {
    const { userId, headers } = await signUp();
    const beta = await createOrThrow(headers, "Beta");
    const alpha = await createOrThrow(headers, "Alpha");

    expect(await listMemberships(userId)).toEqual([
      expect.objectContaining({
        organizationId: alpha,
        name: "Alpha",
        role: "admin",
      }),
      expect.objectContaining({
        organizationId: beta,
        name: "Beta",
        role: "admin",
      }),
    ]);
  });

  it("makes another of the user's organizations active", async () => {
    const { headers } = await signUp();
    const first = await createOrThrow(headers, "First");
    const second = await createOrThrow(headers, "Second");
    expect(
      (await auth.api.getSession({ headers }))?.session.activeOrganizationId,
    ).toBe(second);

    expect(await switchOrganization(headers, first)).toEqual({ ok: true });
    expect(
      (await auth.api.getSession({ headers }))?.session.activeOrganizationId,
    ).toBe(first);
  });

  it("refuses an organization the user isn't a member of", async () => {
    const outsider = await signUp();
    const theirs = await createOrThrow(outsider.headers, "Theirs");

    const { headers } = await signUp();
    const mine = await createOrThrow(headers, "Mine");

    expect(await switchOrganization(headers, theirs)).toEqual({
      ok: false,
      error: "You're not a member of that organization.",
    });
    expect(
      (await auth.api.getSession({ headers }))?.session.activeOrganizationId,
    ).toBe(mine);
  });
});
