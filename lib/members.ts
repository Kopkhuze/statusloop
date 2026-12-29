import { and, asc, eq, inArray, isNull } from "drizzle-orm";

import { db } from "@/db";
import { member, projectMember, user } from "@/db/schema";
import { canInOrg, type OrgAccess } from "@/lib/access";
import { orgRoleNames, type OrgRole } from "@/lib/org-roles";

export type MemberItem = {
  memberId: string;
  userId: string;
  name: string;
  email: string;
  role: OrgRole;
  joinedAt: Date;
};

type Result = { ok: true } | { ok: false; error: string };

const notAllowedMessage = "Only organization admins can manage members.";
const notAllowed: Result = { ok: false, error: notAllowedMessage };
const notFound: Result = { ok: false, error: "That member wasn't found." };
const lastAdmin: Result = {
  ok: false,
  error:
    "An organization needs at least one admin. Make someone else an admin first.",
};

/** Every member of the active organization, oldest first. */
export async function listMembers(access: OrgAccess): Promise<MemberItem[]> {
  if (!canInOrg(access, "org:manage-members")) {
    throw new Error(notAllowedMessage);
  }
  const members = await access.db.select(member).orderBy(asc(member.createdAt));
  if (members.length === 0) {
    return [];
  }
  // Names and emails of this organization's members.
  const people = await db
    .select({ id: user.id, name: user.name, email: user.email })
    .from(user)
    .where(
      inArray(
        user.id,
        members.map((m) => m.userId),
      ),
    );
  const byId = new Map(people.map((p) => [p.id, p]));
  return members.map((m) => ({
    memberId: m.id,
    userId: m.userId,
    name: byId.get(m.userId)?.name ?? "Unknown",
    email: byId.get(m.userId)?.email ?? "",
    role: m.role as OrgRole,
    joinedAt: m.createdAt,
  }));
}

/** Changes a member's org role, keeping at least one admin. */
export async function changeMemberRole(
  access: OrgAccess,
  memberId: string,
  role: string,
): Promise<Result> {
  if (!canInOrg(access, "org:manage-members")) {
    return notAllowed;
  }
  if (!orgRoleNames.includes(role as OrgRole)) {
    return { ok: false, error: "Choose admin, lead or stakeholder." };
  }

  return access.db.transaction(async (tx) => {
    await tx.lockOrganization();
    const [target] = await tx.select(member, eq(member.id, memberId));
    if (!target) {
      return notFound;
    }
    if (target.role === "admin" && role !== "admin") {
      const admins = await tx.select(member, eq(member.role, "admin"));
      if (admins.length <= 1) {
        return lastAdmin;
      }
    }
    await tx.update(member, { role }, eq(member.id, memberId));
    return { ok: true };
  });
}

/**
 * Removes someone from the organization. Their project memberships end too
 * (their past responses are kept), and they lose access at once.
 */
export async function removeMember(
  access: OrgAccess,
  memberId: string,
): Promise<Result & { removedSelf?: boolean }> {
  if (!canInOrg(access, "org:manage-members")) {
    return notAllowed;
  }

  return access.db.transaction(async (tx) => {
    await tx.lockOrganization();
    const [target] = await tx.select(member, eq(member.id, memberId));
    if (!target) {
      return notFound;
    }
    if (target.role === "admin") {
      const admins = await tx.select(member, eq(member.role, "admin"));
      if (admins.length <= 1) {
        return lastAdmin;
      }
    }
    await tx.update(
      projectMember,
      { removedAt: new Date() },
      and(
        eq(projectMember.userId, target.userId),
        isNull(projectMember.removedAt),
      ),
    );
    await tx.delete(member, eq(member.id, memberId));
    return { ok: true, removedSelf: target.userId === access.user.id };
  });
}
