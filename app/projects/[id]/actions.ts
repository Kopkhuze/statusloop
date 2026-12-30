"use server";

import { revalidatePath } from "next/cache";

import { requireProjectPermission } from "@/lib/access";
import { listHistory, type HistoryPage } from "@/lib/history";
import {
  cancelProjectInvitation,
  inviteToProject,
} from "@/lib/project-invitations";
import { addProjectMember, removeProjectMember } from "@/lib/project-members";
import { archiveProject, unarchiveProject } from "@/lib/projects";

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

export type InviteToProjectState = {
  error?: string;
  invitationId?: string;
  added?: boolean;
  email: string;
} | null;

export async function inviteToProjectAction(
  projectId: string,
  _previous: InviteToProjectState,
  form: FormData,
): Promise<InviteToProjectState> {
  const email = String(form.get("email") ?? "");
  const path = `/projects/${projectId}`;
  const access = await requireProjectPermission(
    projectId,
    "project:view",
    path,
  );
  // inviteToProject() refuses people who can't change the project's members.
  const result = await inviteToProject(access, email);
  if (!result.ok) {
    return { error: result.error, email };
  }
  revalidatePath(path);
  return result.added
    ? { added: true, email: "" }
    : { invitationId: result.invitationId, email: "" };
}

export async function cancelProjectInvitationAction(
  projectId: string,
  invitationId: string,
): Promise<{ error?: string }> {
  const path = `/projects/${projectId}`;
  const access = await requireProjectPermission(
    projectId,
    "project:manage-members",
    path,
  );
  const result = await cancelProjectInvitation(access, invitationId);
  if (!result.ok) {
    return { error: result.error };
  }
  revalidatePath(path);
  return {};
}

export async function removeProjectMemberAction(
  projectId: string,
  userId: string,
): Promise<{ error?: string }> {
  const path = `/projects/${projectId}`;
  const access = await requireProjectPermission(
    projectId,
    "project:manage-members",
    path,
  );
  const result = await removeProjectMember(access, userId);
  if (!result.ok) {
    return { error: result.error };
  }
  revalidatePath("/", "layout");
  return {};
}

export async function setProjectArchivedAction(
  projectId: string,
  archived: boolean,
): Promise<{ error?: string }> {
  const path = `/projects/${projectId}`;
  const access = await requireProjectPermission(
    projectId,
    "project:view",
    path,
  );
  // Both refuse people who may not archive or unarchive the project.
  const result = archived
    ? await archiveProject(access)
    : await unarchiveProject(access);
  if (!result.ok) {
    return { error: result.error };
  }
  revalidatePath("/", "layout");
  return {};
}

export async function loadMoreHistoryAction(
  projectId: string,
  cursor: string,
): Promise<HistoryPage> {
  const access = await requireProjectPermission(
    projectId,
    "project:view",
    `/projects/${projectId}`,
  );
  return listHistory(access, cursor);
}
