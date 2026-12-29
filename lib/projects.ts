import { project, projectMember } from "@/db/schema";
import { canInOrg, type OrgAccess } from "@/lib/access";
import {
  maxProjectDescriptionLength,
  maxProjectNameLength,
} from "@/lib/project-limits";

export type CreateProjectResult =
  | { ok: true; projectId: string }
  | { ok: false; field: "name" | "description" | null; error: string };

/** Creates a project in the user's active organization, with them as its lead. */
export async function createProject(
  access: OrgAccess,
  input: { name: string; description: string },
): Promise<CreateProjectResult> {
  if (!canInOrg(access, "project:create")) {
    return {
      ok: false,
      field: null,
      error: "You don't have permission to create projects.",
    };
  }

  const name = input.name.trim();
  const description = input.description.trim();
  if (!name) {
    return { ok: false, field: "name", error: "Enter a project name." };
  }
  if (name.length > maxProjectNameLength) {
    return {
      ok: false,
      field: "name",
      error: `Use a name of ${maxProjectNameLength} characters or fewer.`,
    };
  }
  if (description.length > maxProjectDescriptionLength) {
    return {
      ok: false,
      field: "description",
      error: `Use a description of ${maxProjectDescriptionLength} characters or fewer.`,
    };
  }

  const projectId = await access.db.transaction(async (tx) => {
    const [created] = await tx
      .insert(project, {
        name,
        description: description || null,
        createdBy: access.user.id,
      })
      .returning({ id: project.id });
    await tx.insert(projectMember, {
      projectId: created.id,
      userId: access.user.id,
      projectRole: "lead",
    });
    return created.id;
  });
  return { ok: true, projectId };
}
