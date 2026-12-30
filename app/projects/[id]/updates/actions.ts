"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireProjectPermission } from "@/lib/access";
import {
  createDraft,
  editPublished,
  publishUpdate,
  saveDraft,
  type UpdateSections,
} from "@/lib/updates";

export type UpdateFormState = {
  error?: string;
  field?: keyof UpdateSections;
  saved?: boolean;
  values: UpdateSections;
} | null;

const sectionsFrom = (form: FormData): UpdateSections => ({
  doneThisWeek: String(form.get("doneThisWeek") ?? ""),
  nextWeek: String(form.get("nextWeek") ?? ""),
  risksBlockers: String(form.get("risksBlockers") ?? ""),
});

/**
 * Saves the form as a draft (a new one, or `updateId` if given), or publishes
 * it when the Publish button was pressed.
 */
export async function saveDraftAction(
  projectId: string,
  updateId: string | null,
  _previous: UpdateFormState,
  form: FormData,
): Promise<UpdateFormState> {
  const projectPath = `/projects/${projectId}`;
  // Only the project's leads get past this; others get not-found.
  const access = await requireProjectPermission(
    projectId,
    "draft:write",
    projectPath,
  );
  const values = sectionsFrom(form);

  if (form.get("intent") === "edit" && updateId) {
    // editPublished() refuses people who may not edit published updates.
    const result = await editPublished(access, updateId, values);
    if (!result.ok) {
      return { error: result.error, field: result.field, values };
    }
    revalidatePath(projectPath);
    redirect(`${projectPath}/updates/${updateId}`);
  }

  if (form.get("intent") === "publish") {
    const result = await publishUpdate(access, updateId, values);
    if (!result.ok) {
      return { error: result.error, field: result.field, values };
    }
    revalidatePath(projectPath);
    redirect(projectPath);
  }

  if (!updateId) {
    const result = await createDraft(access, values);
    if (!result.ok) {
      return { error: result.error, field: result.field, values };
    }
    revalidatePath(projectPath);
    redirect(`${projectPath}/updates/${result.updateId}/edit?saved=1`);
  }

  const result = await saveDraft(access, updateId, values);
  if (!result.ok) {
    return { error: result.error, field: result.field, values };
  }
  revalidatePath(projectPath);
  return { saved: true, values };
}
