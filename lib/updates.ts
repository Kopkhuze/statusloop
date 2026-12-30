import { and, desc, eq, inArray, isNotNull, isNull } from "drizzle-orm";

import { db } from "@/db";
import { projectUpdate, user } from "@/db/schema";
import type { ProjectAccess } from "@/lib/access";
import { can } from "@/lib/permissions";

// Weekly updates on a project. A draft (published_at null) is only for the
// project's leads; any of them can edit it, and edits just overwrite.

export const maxSectionLength = 10_000;

export type UpdateSections = {
  doneThisWeek: string;
  nextWeek: string;
  risksBlockers: string;
};

export type UpdateItem = UpdateSections & {
  id: string;
  authorName: string;
  publishedAt: Date | null;
  editedAt: Date | null;
  updatedAt: Date;
};

type Result<T = object> =
  | ({ ok: true } & T)
  | { ok: false; error: string; field?: keyof UpdateSections };

const notAllowed = {
  ok: false,
  error: "Only the project's leads can write updates.",
} as const;

export const sectionLabels: Record<keyof UpdateSections, string> = {
  doneThisWeek: "Done this week",
  nextWeek: "Next week",
  risksBlockers: "Risks / blockers",
};

function clean(input: UpdateSections): Result<{ sections: UpdateSections }> {
  const sections = {
    doneThisWeek: input.doneThisWeek.trim(),
    nextWeek: input.nextWeek.trim(),
    risksBlockers: input.risksBlockers.trim(),
  };
  for (const field of Object.keys(sections) as (keyof UpdateSections)[]) {
    if (sections[field].length > maxSectionLength) {
      return {
        ok: false,
        field,
        error: `Keep "${sectionLabels[field]}" to ${maxSectionLength.toLocaleString("en")} characters or fewer.`,
      };
    }
  }
  return { ok: true, sections };
}

async function withAuthorNames(
  rows: (typeof projectUpdate.$inferSelect)[],
): Promise<UpdateItem[]> {
  if (rows.length === 0) {
    return [];
  }
  // Names of the people who wrote this project's updates.
  const authors = await db
    .select({ id: user.id, name: user.name })
    .from(user)
    .where(
      inArray(
        user.id,
        rows.map((row) => row.authorId),
      ),
    );
  const names = new Map(authors.map((a) => [a.id, a.name]));
  return rows.map((row) => ({
    id: row.id,
    doneThisWeek: row.doneThisWeek,
    nextWeek: row.nextWeek,
    risksBlockers: row.risksBlockers,
    authorName: names.get(row.authorId) ?? "Unknown",
    publishedAt: row.publishedAt,
    editedAt: row.editedAt,
    updatedAt: row.updatedAt,
  }));
}

const draftsOf = (access: ProjectAccess) =>
  and(
    eq(projectUpdate.projectId, access.project.id),
    isNull(projectUpdate.publishedAt),
  );

/** The project's drafts, most recently changed first; leads only. */
export async function listDrafts(access: ProjectAccess): Promise<UpdateItem[]> {
  if (!can(access.facts, "draft:view")) {
    return [];
  }
  const rows = await access.db
    .select(projectUpdate, draftsOf(access))
    .orderBy(desc(projectUpdate.updatedAt));
  return withAuthorNames(rows);
}

/** One of the project's drafts, or null if there's none the user may see. */
export async function getDraft(
  access: ProjectAccess,
  updateId: string,
): Promise<UpdateItem | null> {
  if (!can(access.facts, "draft:view")) {
    return null;
  }
  const rows = await access.db.select(
    projectUpdate,
    and(draftsOf(access), eq(projectUpdate.id, updateId)),
  );
  return (await withAuthorNames(rows))[0] ?? null;
}

/** Saves a new draft; every section may be empty. */
export async function createDraft(
  access: ProjectAccess,
  input: UpdateSections,
): Promise<Result<{ updateId: string }>> {
  if (!can(access.facts, "draft:write")) {
    return notAllowed;
  }
  const cleaned = clean(input);
  if (!cleaned.ok) {
    return cleaned;
  }
  const [created] = await access.db
    .insert(projectUpdate, {
      projectId: access.project.id,
      authorId: access.user.id,
      ...cleaned.sections,
    })
    .returning({ id: projectUpdate.id });
  return { ok: true, updateId: created.id };
}

/** Overwrites a draft; any lead on the project may. */
export async function saveDraft(
  access: ProjectAccess,
  updateId: string,
  input: UpdateSections,
): Promise<Result> {
  if (!can(access.facts, "draft:write")) {
    return notAllowed;
  }
  const cleaned = clean(input);
  if (!cleaned.ok) {
    return cleaned;
  }
  const saved = await access.db
    .update(
      projectUpdate,
      cleaned.sections,
      and(draftsOf(access), eq(projectUpdate.id, updateId)),
    )
    .returning({ id: projectUpdate.id });
  return saved.length > 0
    ? { ok: true }
    : { ok: false, error: "That draft wasn't found." };
}

/** Sections that must be filled in to publish. */
export const requiredSections = ["doneThisWeek", "nextWeek"] as const;

/** Checks that the sections required to publish are filled in. */
export function checkPublishable(
  sections: UpdateSections,
): { ok: true } | { ok: false; field: keyof UpdateSections; error: string } {
  for (const field of requiredSections) {
    if (!sections[field].trim()) {
      return {
        ok: false,
        field,
        error: `Fill in "${sectionLabels[field]}" to publish.`,
      };
    }
  }
  return { ok: true };
}

/**
 * Saves the draft's content and publishes it, so the project's stakeholders
 * see it. Publishing can't be undone. Without `updateId`, publishes a new
 * update straight away.
 */
export async function publishUpdate(
  access: ProjectAccess,
  updateId: string | null,
  input: UpdateSections,
): Promise<Result<{ updateId: string }>> {
  if (!can(access.facts, "update:publish")) {
    return {
      ok: false,
      error: "Only the project's leads can publish updates.",
    };
  }
  const cleaned = clean(input);
  if (!cleaned.ok) {
    return cleaned;
  }
  const publishable = checkPublishable(cleaned.sections);
  if (!publishable.ok) {
    return publishable;
  }

  const publishedAt = new Date();
  if (!updateId) {
    const [created] = await access.db
      .insert(projectUpdate, {
        projectId: access.project.id,
        authorId: access.user.id,
        ...cleaned.sections,
        publishedAt,
      })
      .returning({ id: projectUpdate.id });
    return { ok: true, updateId: created.id };
  }
  const published = await access.db
    .update(
      projectUpdate,
      { ...cleaned.sections, publishedAt },
      and(draftsOf(access), eq(projectUpdate.id, updateId)),
    )
    .returning({ id: projectUpdate.id });
  return published.length > 0
    ? { ok: true, updateId }
    : {
        ok: false,
        error: "That draft wasn't found. It may already be published.",
      };
}

/** The project's published updates, newest first. */
export async function listPublished(
  access: ProjectAccess,
): Promise<UpdateItem[]> {
  if (!can(access.facts, "project:view")) {
    return [];
  }
  const rows = await access.db
    .select(
      projectUpdate,
      and(
        eq(projectUpdate.projectId, access.project.id),
        isNotNull(projectUpdate.publishedAt),
      ),
    )
    .orderBy(desc(projectUpdate.publishedAt));
  return withAuthorNames(rows);
}
