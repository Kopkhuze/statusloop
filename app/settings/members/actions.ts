"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireOrgPermission } from "@/lib/access";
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
