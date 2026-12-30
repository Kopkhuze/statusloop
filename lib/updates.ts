import { and, desc, eq, inArray, isNotNull, isNull } from "drizzle-orm";

import { db } from "@/db";
import { projectUpdate, updateRevision, user } from "@/db/schema";
import type { ProjectAccess } from "@/lib/access";
import { notifyUpdatePosted } from "@/lib/notifications";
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

// Adds author names to update rows.
export async function withAuthorNames(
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
  // The update and its notifications are saved together.
  return access.db.transaction(async (tx) => {
    let publishedId: string | undefined;
    if (!updateId) {
      const [created] = await tx
        .insert(projectUpdate, {
          projectId: access.project.id,
          authorId: access.user.id,
          ...cleaned.sections,
          publishedAt,
        })
        .returning({ id: projectUpdate.id });
      publishedId = created.id;
    } else {
      const [published] = await tx
        .update(
          projectUpdate,
          { ...cleaned.sections, publishedAt },
          and(draftsOf(access), eq(projectUpdate.id, updateId)),
        )
        .returning({ id: projectUpdate.id });
      publishedId = published?.id;
    }
    if (!publishedId) {
      return {
        ok: false,
        error: "That draft wasn't found. It may already be published.",
      };
    }
    await notifyUpdatePosted(tx, {
      actorId: access.user.id,
      projectId: access.project.id,
      updateId: publishedId,
    });
    return { ok: true, updateId: publishedId };
  });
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

const publishedOf = (access: ProjectAccess) =>
  and(
    eq(projectUpdate.projectId, access.project.id),
    isNotNull(projectUpdate.publishedAt),
  );

/** One of the project's published updates, or null. */
export async function getPublished(
  access: ProjectAccess,
  updateId: string,
): Promise<UpdateItem | null> {
  if (!can(access.facts, "project:view")) {
    return null;
  }
  const rows = await access.db.select(
    projectUpdate,
    and(publishedOf(access), eq(projectUpdate.id, updateId)),
  );
  return (await withAuthorNames(rows))[0] ?? null;
}

/**
 * Edits a published update. In one transaction, the content from before the
 * edit is saved as the next revision, then the change is applied. Saving
 * without changes saves no revision. Sends no notifications.
 */
export async function editPublished(
  access: ProjectAccess,
  updateId: string,
  input: UpdateSections,
): Promise<Result<{ changed: boolean }>> {
  if (!can(access.facts, "update:edit-published")) {
    return {
      ok: false,
      error: "Only the project's leads can edit published updates.",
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
  const next = cleaned.sections;

  return access.db.transaction(async (tx) => {
    // Edits to the same organization's updates take turns, so two edits
    // can't claim the same revision number.
    await tx.lockOrganization();
    const where = and(publishedOf(access), eq(projectUpdate.id, updateId));
    const [current] = await tx.select(projectUpdate, where);
    if (!current) {
      return { ok: false, error: "That update wasn't found." };
    }
    const unchanged =
      current.doneThisWeek === next.doneThisWeek &&
      current.nextWeek === next.nextWeek &&
      current.risksBlockers === next.risksBlockers;
    if (unchanged) {
      return { ok: true, changed: false };
    }

    const previous = await tx.select(
      updateRevision,
      eq(updateRevision.updateId, updateId),
    );
    await tx.insert(updateRevision, {
      updateId,
      revisionNumber: previous.length + 1,
      doneThisWeek: current.doneThisWeek,
      nextWeek: current.nextWeek,
      risksBlockers: current.risksBlockers,
      editedBy: access.user.id,
    });
    await tx.update(
      projectUpdate,
      { ...next, editedAt: new Date(), editedBy: access.user.id },
      where,
    );
    return { ok: true, changed: true };
  });
}

export type Revision = UpdateSections & {
  revisionNumber: number;
  replacedBy: string;
  replacedAt: Date;
};

/** A published update's previous versions, newest first. */
export async function listRevisions(
  access: ProjectAccess,
  updateId: string,
): Promise<Revision[]> {
  if (!(await getPublished(access, updateId))) {
    return [];
  }
  const rows = await access.db
    .select(updateRevision, eq(updateRevision.updateId, updateId))
    .orderBy(desc(updateRevision.revisionNumber));
  if (rows.length === 0) {
    return [];
  }
  // Names of the leads who made the edits.
  const editors = await db
    .select({ id: user.id, name: user.name })
    .from(user)
    .where(
      inArray(
        user.id,
        rows.map((row) => row.editedBy),
      ),
    );
  const names = new Map(editors.map((e) => [e.id, e.name]));
  return rows.map((row) => ({
    revisionNumber: row.revisionNumber,
    doneThisWeek: row.doneThisWeek,
    nextWeek: row.nextWeek,
    risksBlockers: row.risksBlockers,
    replacedBy: names.get(row.editedBy) ?? "Unknown",
    replacedAt: row.createdAt,
  }));
}
