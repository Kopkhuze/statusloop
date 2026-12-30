"use server";

import { revalidatePath } from "next/cache";

import { requireProjectPermission } from "@/lib/access";
import { addProjectMember } from "@/lib/project-members";

export async function addProjectMemberAction(
  projectId: string,
  userId: string,
  role: string,
): Promise<{ error?: string }> {
  const path = `/projects/${projectId}`;
  // People who can't change the project's members get not-found.
  const access = await requireProjectPermission(
    projectId,
    "project:manage-members",
    path,
  );
  const result = await addProjectMember(access, userId, role);
  if (!result.ok) {
    return { error: result.error };
  }
  revalidatePath(path);
  return {};
}
