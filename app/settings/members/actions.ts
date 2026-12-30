"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { requireOrgPermission } from "@/lib/access";
import { cancelInvitation, createInvitation } from "@/lib/invitations";
import { changeMemberRole, removeMember } from "@/lib/members";

const page = "/settings/members";

export async function changeMemberRoleAction(
  memberId: string,
  role: string,
): Promise<{ error?: string }> {
  // Non-admins get not-found, as for the page.
  const access = await requireOrgPermission("org:manage-members", page);
  const result = await changeMemberRole(access, memberId, role);
  if (!result.ok) {
    return { error: result.error };
  }
  revalidatePath("/", "layout");
  return {};
}

export async function removeMemberAction(
  memberId: string,
): Promise<{ error?: string }> {
  const access = await requireOrgPermission("org:manage-members", page);
  const result = await removeMember(access, memberId);
  if (!result.ok) {
    return { error: result.error };
  }
  revalidatePath("/", "layout");
  if (result.removedSelf) {
    // They've left this organization; move them on to another.
    redirect("/");
  }
  return {};
}

export type CreateInvitationState = {
  error?: string;
  invitationId?: string;
  email: string;
  role: string;
} | null;

export async function createInvitationAction(
  _previous: CreateInvitationState,
  form: FormData,
): Promise<CreateInvitationState> {
  const email = String(form.get("email") ?? "");
  const role = String(form.get("role") ?? "");
  const access = await requireOrgPermission("org:manage-members", page);
  const result = await createInvitation(access, await headers(), {
    email,
    role,
  });
  if (!result.ok) {
    return { error: result.error, email, role };
  }
  revalidatePath(page);
  return { invitationId: result.invitationId, email: "", role };
}

export async function cancelInvitationAction(
  invitationId: string,
): Promise<{ error?: string }> {
  const access = await requireOrgPermission("org:manage-members", page);
  const result = await cancelInvitation(access, await headers(), invitationId);
  if (!result.ok) {
    return { error: result.error };
  }
  revalidatePath(page);
  return {};
}
