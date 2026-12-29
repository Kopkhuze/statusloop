"use server";

import { redirect } from "next/navigation";

import { requireOrgAccess } from "@/lib/access";
import { createProject } from "@/lib/projects";

export type CreateProjectState = {
  field: "name" | "description" | null;
  error: string;
  name: string;
  description: string;
} | null;

export async function createProjectAction(
  _previous: CreateProjectState,
  form: FormData,
): Promise<CreateProjectState> {
  const name = String(form.get("name") ?? "");
  const description = String(form.get("description") ?? "");

  // createProject() refuses users who may not create projects.
  const access = await requireOrgAccess("/projects/new");
  const result = await createProject(access, { name, description });
  if (!result.ok) {
    return { field: result.field, error: result.error, name, description };
  }
  redirect(`/projects/${result.projectId}`);
}
