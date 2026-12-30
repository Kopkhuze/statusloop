"use server";

import { revalidatePath } from "next/cache";

import { requireProjectPermission } from "@/lib/access";
import { respond } from "@/lib/responses";

export async function respondAction(
  projectId: string,
  updateId: string,
  rating: string,
  comment?: string,
): Promise<{ error?: string }> {
  const path = `/projects/${projectId}/updates/${updateId}`;
  // People who can't respond get not-found, as for anything they can't do.
  const access = await requireProjectPermission(
    projectId,
    "response:submit",
    path,
  );
  const result = await respond(access, updateId, { rating, comment });
  if (!result.ok) {
    return { error: result.error };
  }
  revalidatePath(path);
  revalidatePath(`/projects/${projectId}`);
  return {};
}
