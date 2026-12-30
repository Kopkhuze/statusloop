import { APIError } from "better-auth/api";
import { and, desc, eq } from "drizzle-orm";

import { invitation } from "@/db/schema";
import { canInOrg, type OrgAccess } from "@/lib/access";
import { auth } from "@/lib/auth";
import { orgRoleNames, type OrgRole } from "@/lib/org-roles";

// Organization invitations, shared as links: v1 sends no email. Better Auth
// stores them and checks that the invitation is pending, unexpired and
// accepted by an account with the invited email address.

const notAllowed = {
  ok: false,
  error: "Only organization admins can manage invitations.",
} as const;

const errorCode = (error: unknown) =>
  error instanceof APIError
    ? (error.body?.code as string | undefined)
    : undefined;

export type PendingInvitation = {
  id: string;
  email: string;
  role: OrgRole;
  expiresAt: Date;
  expired: boolean;
};

/** Invites `email` to the active organization with `role`. */
export async function createInvitation(
  access: OrgAccess,
  requestHeaders: Headers,
  input: { email: string; role: string },
): Promise<{ ok: true; invitationId: string } | { ok: false; error: string }> {
  if (!canInOrg(access, "org:manage-members")) {
    return notAllowed;
  }
  const email = input.email.trim().toLowerCase();
  if (!orgRoleNames.includes(input.role as OrgRole)) {
    return { ok: false, error: "Choose admin, lead or stakeholder." };
  }

  try {
    const created = await auth.api.createInvitation({
      body: {
        email,
        role: input.role as OrgRole,
        organizationId: access.organizationId,
      },
      headers: requestHeaders,
    });
    return { ok: true, invitationId: created.id };
  } catch (error) {
    switch (errorCode(error)) {
      case "INVALID_EMAIL":
        return { ok: false, error: "Enter a valid email address." };
      case "USER_IS_ALREADY_A_MEMBER_OF_THIS_ORGANIZATION":
        return { ok: false, error: `${email} is already a member.` };
      case "USER_IS_ALREADY_INVITED_TO_THIS_ORGANIZATION":
        return {
          ok: false,
          error: `${email} already has a pending invitation. Copy its link from the list below.`,
        };
    }
    throw error;
  }
}

/** The active organization's pending invitations, newest first. */
export async function listPendingInvitations(
  access: OrgAccess,
): Promise<PendingInvitation[]> {
  if (!canInOrg(access, "org:manage-members")) {
    throw new Error(notAllowed.error);
  }
  const rows = await access.db
    .select(invitation, eq(invitation.status, "pending"))
    .orderBy(desc(invitation.createdAt));
  const now = Date.now();
  return rows.map((row) => ({
    id: row.id,
    email: row.email,
    role: row.role as OrgRole,
    expiresAt: row.expiresAt,
    expired: row.expiresAt.getTime() < now,
  }));
}

/** Cancels one of the active organization's pending invitations. */
export async function cancelInvitation(
  access: OrgAccess,
  requestHeaders: Headers,
  invitationId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!canInOrg(access, "org:manage-members")) {
    return notAllowed;
  }
  const [found] = await access.db.select(
    invitation,
    and(eq(invitation.id, invitationId), eq(invitation.status, "pending")),
  );
  if (!found) {
    return { ok: false, error: "That invitation wasn't found." };
  }
  await auth.api.cancelInvitation({
    body: { invitationId },
    headers: requestHeaders,
  });
  return { ok: true };
}

export type InvitationForUser =
  | {
      status: "ok";
      organizationName: string;
      role: OrgRole;
      email: string;
    }
  | { status: "unavailable" } // expired, canceled, used or never existed
  | { status: "wrong-account" };

/** The invitation as the signed-in user may see it. */
export async function getInvitationForUser(
  requestHeaders: Headers,
  invitationId: string,
): Promise<InvitationForUser> {
  try {
    const found = await auth.api.getInvitation({
      query: { id: invitationId },
      headers: requestHeaders,
    });
    return {
      status: "ok",
      organizationName: found.organizationName,
      role: found.role as OrgRole,
      email: found.email,
    };
  } catch (error) {
    if (errorCode(error) === "YOU_ARE_NOT_THE_RECIPIENT_OF_THE_INVITATION") {
      return { status: "wrong-account" };
    }
    if (error instanceof APIError) {
      return { status: "unavailable" };
    }
    throw error;
  }
}

/** Joins the organization; Better Auth also makes it active. */
export async function acceptInvitation(
  requestHeaders: Headers,
  invitationId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await auth.api.acceptInvitation({
      body: { invitationId },
      headers: requestHeaders,
    });
    return { ok: true };
  } catch (error) {
    if (errorCode(error) === "YOU_ARE_NOT_THE_RECIPIENT_OF_THE_INVITATION") {
      return {
        ok: false,
        error: "This invitation is for a different email address.",
      };
    }
    if (error instanceof APIError) {
      return {
        ok: false,
        error: "This invitation has expired or is no longer valid.",
      };
    }
    throw error;
  }
}
