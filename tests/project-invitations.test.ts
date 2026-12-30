import { randomUUID } from "node:crypto";

import { and, eq, like } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { client, db } from "@/db";
import {
  invitation,
  member,
  organization,
  project,
  projectMember,
  user,
} from "@/db/schema";
import { requireOrgAccess, requireProjectPermission } from "@/lib/access";
import { auth } from "@/lib/auth";
import { acceptInvitation, createInvitation } from "@/lib/invitations";
import { createOrganization } from "@/lib/organizations";
import {
  cancelProjectInvitation,
  inviteToProject,
  listPendingProjectInvitations,
} from "@/lib/project-invitations";
import { createProject } from "@/lib/projects";

const request = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock("next/headers", () => ({
  headers: async () => request.headers,
  cookies: async () => ({ get: () => undefined, set: () => {} }),
}));

const tag = randomUUID().slice(0, 8);
const email = (name: string) =>
  `pinv-${name}-${randomUUID().slice(0, 6)}-${tag}@example.com`;

async function signUp(address: string) {
  const { headers, response } = await auth.api.signUpEmail({
    body: {
      name: "Project Invite Tester",
      email: address,
      password: "correct-horse",
    },
    returnHeaders: true,
  });
  const cookie = headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");
  return { userId: response.user.id, headers: new Headers({ cookie }) };
}

let orgId: string;
let admin: Awaited<ReturnType<typeof signUp>>;
let lead: Awaited<ReturnType<typeof signUp>>;
let stakeholder: Awaited<ReturnType<typeof signUp>>;
let stakeholderEmail: string;

const projectAccess = async (headers: Headers, projectId: string) => {
  request.headers = headers;
  return requireProjectPermission(projectId, "project:view", "/");
};

async function newProject(name: string) {
  request.headers = lead.headers;
  const result = await createProject(await requireOrgAccess("/"), {
    name,
    description: "",
  });
  if (!result.ok) throw new Error(result.error);
  return result.projectId;
}

async function inviteOrThrow(projectId: string, address: string) {
  const result = await inviteToProject(
    await projectAccess(lead.headers, projectId),
    address,
  );
  if (!result.ok || result.added) throw new Error(JSON.stringify(result));
  return result.invitationId;
}

const projectRole = async (projectId: string, userId: string) =>
  (
    await db
      .select()
      .from(projectMember)
      .where(
        and(
          eq(projectMember.projectId, projectId),
          eq(projectMember.userId, userId),
        ),
      )
  )[0];

beforeAll(async () => {
  admin = await signUp(email("admin"));
  const created = await createOrganization(admin.headers, {
    name: "Invites",
    slug: `pinv-${tag}`,
  });
  if (!created.ok) throw new Error(created.error);
  orgId = created.organizationId;

  // An org lead and an org stakeholder, added directly.
  lead = await signUp(email("lead"));
  stakeholderEmail = email("stakeholder");
  stakeholder = await signUp(stakeholderEmail);
  await db.insert(member).values([
    { id: randomUUID(), orgId, userId: lead.userId, role: "lead" },
    {
      id: randomUUID(),
      orgId,
      userId: stakeholder.userId,
      role: "stakeholder",
    },
  ]);
  for (const person of [lead, stakeholder]) {
    await auth.api.setActiveOrganization({
      body: { organizationId: orgId },
      headers: person.headers,
    });
  }
});

afterAll(async () => {
  await db.delete(organization).where(like(organization.slug, `%${tag}%`));
  const created = await db
    .select()
    .from(user)
    .where(like(user.email, `%-${tag}@example.com`));
  for (const { id } of created) {
    const owned = await db.select().from(member).where(eq(member.userId, id));
    for (const m of owned) {
      await db.delete(organization).where(eq(organization.id, m.orgId));
    }
  }
  await db.delete(project).where(eq(project.orgId, orgId));
  await db.delete(user).where(like(user.email, `%-${tag}@example.com`));
  await client.end();
});

describe("inviting a new person to a project", () => {
  it("creates a stakeholder invitation for the project, and accepting adds both memberships", async () => {
    const projectId = await newProject("Apollo");
    const address = email("newcomer");
    const invitationId = await inviteOrThrow(projectId, address);

    const [row] = await db
      .select()
      .from(invitation)
      .where(eq(invitation.id, invitationId));
    expect(row).toMatchObject({
      orgId,
      email: address,
      role: "stakeholder",
      status: "pending",
      projectId,
      inviterId: lead.userId,
    });

    const newcomer = await signUp(address);
    expect(await acceptInvitation(newcomer.headers, invitationId)).toEqual({
      ok: true,
    });

    const [orgRow] = await db
      .select()
      .from(member)
      .where(and(eq(member.orgId, orgId), eq(member.userId, newcomer.userId)));
    expect(orgRow.role).toBe("stakeholder");
    expect(await projectRole(projectId, newcomer.userId)).toMatchObject({
      projectRole: "stakeholder",
      removedAt: null,
      orgId,
    });
  });

  it("works for someone with an account in another organization", async () => {
    const projectId = await newProject("Borealis");
    const address = email("elsewhere");
    const elsewhere = await signUp(address);
    await createOrganization(elsewhere.headers, {
      name: "Elsewhere",
      slug: `else-${randomUUID().slice(0, 6)}-${tag}`,
    });

    const invitationId = await inviteOrThrow(projectId, address);
    expect(await acceptInvitation(elsewhere.headers, invitationId)).toEqual({
      ok: true,
    });
    expect(await projectRole(projectId, elsewhere.userId)).toMatchObject({
      projectRole: "stakeholder",
    });
  });

  it("returns the same invitation when asked again for the same project", async () => {
    const projectId = await newProject("Cosmos");
    const address = email("twice");
    const first = await inviteOrThrow(projectId, address);
    expect(await inviteOrThrow(projectId, address.toUpperCase())).toBe(first);
  });

  it("lists pending project invitations and lets a lead cancel one", async () => {
    const projectId = await newProject("Dione");
    const address = email("canceled");
    const invitationId = await inviteOrThrow(projectId, address);

    const access = await projectAccess(lead.headers, projectId);
    expect(
      (await listPendingProjectInvitations(access)).map((i) => i.email),
    ).toEqual([address]);
    expect(await cancelProjectInvitation(access, invitationId)).toEqual({
      ok: true,
    });
    expect(await listPendingProjectInvitations(access)).toEqual([]);

    const invitee = await signUp(address);
    expect(await acceptInvitation(invitee.headers, invitationId)).toMatchObject(
      { ok: false },
    );
  });

  it("can't cancel another project's invitation", async () => {
    const theirs = await newProject("Europa");
    const invitationId = await inviteOrThrow(theirs, email("other-project"));
    const mine = await newProject("Fornax");
    const result = await cancelProjectInvitation(
      await projectAccess(lead.headers, mine),
      invitationId,
    );
    expect(result).toEqual({
      ok: false,
      error: "That invitation wasn't found.",
    });
  });

  it("joins the organization but not a project archived since the invitation", async () => {
    const projectId = await newProject("Ganymede");
    const address = email("late");
    const invitationId = await inviteOrThrow(projectId, address);
    await db
      .update(project)
      .set({ archivedAt: new Date() })
      .where(eq(project.id, projectId));

    const invitee = await signUp(address);
    expect(await acceptInvitation(invitee.headers, invitationId)).toEqual({
      ok: true,
    });
    expect(await projectRole(projectId, invitee.userId)).toBeUndefined();
  });
});

describe("inviting someone already in the organization", () => {
  it("adds them to the project directly, with no invitation", async () => {
    const projectId = await newProject("Hyperion");
    const result = await inviteToProject(
      await projectAccess(lead.headers, projectId),
      stakeholderEmail,
    );
    expect(result).toEqual({ ok: true, added: true });
    expect(await projectRole(projectId, stakeholder.userId)).toMatchObject({
      projectRole: "stakeholder",
    });
    const invites = await db
      .select()
      .from(invitation)
      .where(
        and(
          eq(invitation.email, stakeholderEmail),
          eq(invitation.orgId, orgId),
        ),
      );
    expect(invites).toEqual([]);
  });
});

describe("who can invite", () => {
  it("refuses an archived project", async () => {
    const projectId = await newProject("Io");
    await db
      .update(project)
      .set({ archivedAt: new Date() })
      .where(eq(project.id, projectId));
    const result = await inviteToProject(
      await projectAccess(lead.headers, projectId),
      email("archived"),
    );
    expect(result).toEqual({ ok: false, error: "This project is archived." });
  });

  it("refuses a project stakeholder", async () => {
    const projectId = await newProject("Janus");
    await db.insert(projectMember).values({
      projectId,
      userId: stakeholder.userId,
      orgId,
      projectRole: "stakeholder",
    });
    const result = await inviteToProject(
      await projectAccess(stakeholder.headers, projectId),
      email("nope"),
    );
    expect(result).toMatchObject({ ok: false });
  });

  it("lets an org admin who isn't on the project invite", async () => {
    const projectId = await newProject("Kale");
    const result = await inviteToProject(
      await projectAccess(admin.headers, projectId),
      email("by-admin"),
    );
    expect(result).toMatchObject({ ok: true, added: false });
  });

  it("still doesn't let an org lead create org-wide invitations", async () => {
    request.headers = lead.headers;
    const result = await createInvitation(
      await requireOrgAccess("/"),
      lead.headers,
      {
        email: email("org-wide"),
        role: "stakeholder",
      },
    );
    expect(result).toMatchObject({ ok: false });
    await expect(
      auth.api.createInvitation({
        body: {
          email: email("raw"),
          role: "stakeholder",
          organizationId: orgId,
        },
        headers: lead.headers,
      }),
    ).rejects.toThrow();
  });
});
