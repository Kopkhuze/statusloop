import { and, desc, eq, inArray, isNotNull, sql } from "drizzle-orm";

import { projectUpdate, response } from "@/db/schema";
import type { ProjectAccess } from "@/lib/access";
import { can } from "@/lib/permissions";
import type { Rating } from "@/lib/ratings";
import { countRatings, type RatingCounts } from "@/lib/responses";
import { withAuthorNames, type UpdateItem } from "@/lib/updates";

// A project's published updates, a page at a time, with their rating counts.

export const historyPageSize = 10;

export type HistoryItem = UpdateItem & { counts: RatingCounts };

export type HistoryPage = {
  items: HistoryItem[];
  /** Pass to the next call for the following page; null when there's no more. */
  nextCursor: string | null;
};

// The cursor is the last item's publish time and id, so paging walks the
// (project_id, published_at) index instead of skipping rows.
const encodeCursor = (item: { publishedAt: Date | null; id: string }) =>
  `${item.publishedAt!.toISOString()}|${item.id}`;

function decodeCursor(
  cursor: string,
): { publishedAt: string; id: string } | null {
  const [publishedAt, id] = cursor.split("|");
  if (!id || Number.isNaN(Date.parse(publishedAt))) {
    return null;
  }
  return { publishedAt, id };
}

/** Published updates, newest first; drafts never appear. */
export async function listHistory(
  access: ProjectAccess,
  cursor: string | null = null,
  pageSize = historyPageSize,
): Promise<HistoryPage> {
  if (!can(access.facts, "project:view")) {
    return { items: [], nextCursor: null };
  }
  const after = cursor ? decodeCursor(cursor) : null;
  const rows = await access.db
    .select(
      projectUpdate,
      and(
        eq(projectUpdate.projectId, access.project.id),
        isNotNull(projectUpdate.publishedAt),
        after
          ? sql`(${projectUpdate.publishedAt}, ${projectUpdate.id}) < (${after.publishedAt}::timestamptz, ${after.id})`
          : undefined,
      ),
    )
    .orderBy(desc(projectUpdate.publishedAt), desc(projectUpdate.id))
    .limit(pageSize + 1);

  const page = rows.slice(0, pageSize);
  const updates = await withAuthorNames(page);
  const ratings = page.length
    ? await access.db.select(
        response,
        inArray(
          response.updateId,
          page.map((row) => row.id),
        ),
      )
    : [];

  const items = updates.map((update) => ({
    ...update,
    counts: countRatings(
      ratings
        .filter((r) => r.updateId === update.id)
        .map((r) => r.rating as Rating),
    ),
  }));
  return {
    items,
    nextCursor:
      rows.length > pageSize ? encodeCursor(page[page.length - 1]) : null,
  };
}
