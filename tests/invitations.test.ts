import { randomUUID } from "node:crypto";

import { and, eq, like } from "drizzle-orm";
import { afterAll, describe, expect, it, vi } from "vitest";

import { client, db } from "@/db";
import { invitation, member, organization, user } from "@/db/schema";
import { requireOrgAccess } from "@/lib/access";
import { auth } from "@/lib/auth";
import {
  acceptInvitation,
  cancelInvitation,
  createInvitation,
  getInvitationForUser,
  listPendingInvitations,
} from "@/lib/invitations";
import { createOrganization } from "@/lib/organizations";

// requireOrgAccess() reads the request headers; tests point them at whoever
// is acting.
const request = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock("next/headers", () => ({
  headers: async () => request.headers,
  cookies: async () => ({ get: () => undefined, set: () => {} }),
}));

const tag = randomUUID().slice(0, 8);
const email = (name: string) =>
  `invite-${name}-${randomUUID().slice(0, 6)}-${tag}@example.com`;

async function signUp(address: string): Promise<Headers> {
  const { headers } = await auth.api.signUpEmail({
    body: { name: "Invite Tester", email: address, password: "correct-horse" },
    returnHeaders: true,
  });
  return new Headers({
    cookie: headers
      .getSetCookie()
      .map((value) => value.split(";")[0])
      .join("; "),
  });
}

async function newOrganization(name: string) {
  const headers = await signUp(email(`${name}-admin`));
  const result = await createOrganization(headers, {
    name,
    slug: `${name.toLowerCase()}-${randomUUID().slice(0, 8)}`,
  });
  if (!result.ok) throw new Error(result.error);
  return { headers, organizationId: result.organizationId };
}

const accessFor = async (headers: Headers) => {
  request.headers = headers;
  return requireOrgAccess("/");
};

async function invite(
  admin: { headers: Headers },
  address: string,
  role = "stakeholder",
) {
  const result = await createInvitation(
    await accessFor(admin.headers),
    admin.headers,
    {
      email: address,
      role,
    },
  );
  if (!result.ok) throw new Error(result.error);
  return result.invitationId;
}

const activeOrg = async (headers: Headers) =>
  (await auth.api.getSession({ headers }))?.session.activeOrganizationId;

afterAll(async () => {
  const created = await db
    .select()
    .from(user)
    .where(like(user.email, `%-${tag}@example.com`));
  for (const { id } of created) {
    const memberships = await db
      .select()
      .from(member)
      .where(eq(member.userId, id));
    for (const m of memberships) {
      await db.delete(organization).where(eq(organization.id, m.orgId));
    }
  }
  await db.delete(user).where(like(user.email, `%-${tag}@example.com`));
  await client.end();
});

describe("creating an invitation", () => {
  it("doesn't send email: no sender is configured", () => {
    const plugin = auth.options.plugins?.find((p) => p.id === "organization");
    expect(
      (plugin as { options?: { sendInvitationEmail?: unknown } }).options
        ?.sendInvitationEmail,
    ).toBeUndefined();
  });

  it("lets an admin invite someone with a role", async () => {
    const acme = await newOrganization("Acme");
    const address = email("new");
    const id = await invite(acme, address, "lead");

    const [row] = await db
      .select()
      .from(invitation)
      .where(eq(invitation.id, id));
    expect(row).toMatchObject({
      orgId: acme.organizationId,
      email: address,
      role: "lead",
      status: "pending",
    });
    const pending = await listPendingInvitations(await accessFor(acme.headers));
    expect(pending.map((p) => p.email)).toEqual([address]);
  });

  it("refuses a non-admin", async () => {
    const acme = await newOrganization("Acme");
    const leadEmail = email("lead");
    await invite(acme, leadEmail, "lead");
    const leadHeaders = await signUp(leadEmail);
    const [pendingId] = (
      await listPendingInvitations(await accessFor(acme.headers))
    ).map((p) => p.id);
    await acceptInvitation(leadHeaders, pendingId);

    const result = await createInvitation(
      await accessFor(leadHeaders),
      leadHeaders,
      {
        email: email("someone"),
        role: "stakeholder",
      },
    );
    expect(result).toEqual({
      ok: false,
      error: "Only organization admins can manage invitations.",
    });
  });

  it("says so when the email is already a member", async () => {
    const acme = await newOrganization("Acme");
    const address = email("member");
    const id = await invite(acme, address);
    await acceptInvitation(await signUp(address), id);

    const result = await createInvitation(
      await accessFor(acme.headers),
      acme.headers,
      {
        email: address.toUpperCase(),
        role: "lead",
      },
    );
    expect(result).toEqual({
      ok: false,
      error: `${address} is already a member.`,
    });
  });

  it("says so when the email already has a pending invitation", async () => {
    const acme = await newOrganization("Acme");
    const address = email("twice");
    await invite(acme, address);
    const result = await createInvitation(
      await accessFor(acme.headers),
      acme.headers,
      {
        email: address,
        role: "stakeholder",
      },
    );
    expect(result).toMatchObject({
      ok: false,
      error: expect.stringContaining("pending invitation"),
    });
  });
});

describe("accepting an invitation", () => {
  it("lets a new person sign up and join with the invited role", async () => {
    const acme = await newOrganization("Acme");
    const address = email("newcomer");
    const id = await invite(acme, address, "lead");

    const headers = await signUp(address);
    expect(await getInvitationForUser(headers, id)).toEqual({
      status: "ok",
      organizationName: "Acme",
      role: "lead",
      email: address,
    });
    expect(await acceptInvitation(headers, id)).toEqual({ ok: true });

    expect(await activeOrg(headers)).toBe(acme.organizationId);
    const access = await accessFor(headers);
    expect(access.orgRole).toBe("lead");
  });

  it("lets someone already in another organization join and switches them to it", async () => {
    const acme = await newOrganization("Acme");
    const globex = await newOrganization("Globex");
    const globexAdminEmail = (await auth.api.getSession({
      headers: globex.headers,
    }))!.user.email;

    const id = await invite(acme, globexAdminEmail, "stakeholder");
    expect(await acceptInvitation(globex.headers, id)).toEqual({ ok: true });
    expect(await activeOrg(globex.headers)).toBe(acme.organizationId);

    const memberships = await db
      .select()
      .from(member)
      .where(
        eq(
          member.userId,
          (await auth.api.getSession({ headers: globex.headers }))!.user.id,
        ),
      );
    expect(memberships.map((m) => m.role).sort()).toEqual([
      "admin",
      "stakeholder",
    ]);
  });

  it("must be accepted by an account with the invited email", async () => {
    const acme = await newOrganization("Acme");
    const id = await invite(acme, email("intended"));
    const someoneElse = await signUp(email("someone-else"));

    expect(await getInvitationForUser(someoneElse, id)).toEqual({
      status: "wrong-account",
    });
    expect(await acceptInvitation(someoneElse, id)).toMatchObject({
      ok: false,
      error: expect.stringContaining("different email"),
    });
    const joined = await db
      .select()
      .from(member)
      .where(eq(member.orgId, acme.organizationId));
    expect(joined).toHaveLength(1);
  });

  it("can't be used twice", async () => {
    const acme = await newOrganization("Acme");
    const address = email("once");
    const id = await invite(acme, address);
    const headers = await signUp(address);
    await acceptInvitation(headers, id);
    expect(await getInvitationForUser(headers, id)).toEqual({
      status: "unavailable",
    });
  });
});

describe("canceling and expiry", () => {
  it("lets an admin cancel a pending invitation, which then can't be accepted", async () => {
    const acme = await newOrganization("Acme");
    const address = email("canceled");
    const id = await invite(acme, address);

    expect(
      await cancelInvitation(await accessFor(acme.headers), acme.headers, id),
    ).toEqual({ ok: true });
    expect(await listPendingInvitations(await accessFor(acme.headers))).toEqual(
      [],
    );

    const headers = await signUp(address);
    expect(await getInvitationForUser(headers, id)).toEqual({
      status: "unavailable",
    });
    expect(await acceptInvitation(headers, id)).toMatchObject({ ok: false });
  });

  it("can't cancel another organization's invitation", async () => {
    const acme = await newOrganization("Acme");
    const globex = await newOrganization("Globex");
    const id = await invite(acme, email("theirs"));

    expect(
      await cancelInvitation(
        await accessFor(globex.headers),
        globex.headers,
        id,
      ),
    ).toEqual({ ok: false, error: "That invitation wasn't found." });
    const [row] = await db
      .select()
      .from(invitation)
      .where(eq(invitation.id, id));
    expect(row.status).toBe("pending");
  });

  it("marks an expired invitation and refuses to accept it", async () => {
    const acme = await newOrganization("Acme");
    const address = email("late");
    const id = await invite(acme, address);
    await db
      .update(invitation)
      .set({ expiresAt: new Date(Date.now() - 60_000) })
      .where(and(eq(invitation.id, id)));

    const [listed] = await listPendingInvitations(
      await accessFor(acme.headers),
    );
    expect(listed).toMatchObject({ id, expired: true });

    const headers = await signUp(address);
    expect(await getInvitationForUser(headers, id)).toEqual({
      status: "unavailable",
    });
    expect(await acceptInvitation(headers, id)).toMatchObject({
      ok: false,
      error: expect.stringContaining("expired"),
    });
  });
});
