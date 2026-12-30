import { and, eq, sql } from "drizzle-orm";

import { response } from "@/db/schema";
import type { ProjectAccess } from "@/lib/access";
import { can } from "@/lib/permissions";
import { ratingNames, type Rating } from "@/lib/ratings";
import { getPublished } from "@/lib/updates";

export const maxCommentLength = 2_000;

export type MyResponse = {
  rating: Rating;
  comment: string | null;
  createdAt: Date;
  updatedAt: Date;
};

/** The signed-in user's response to an update, if they've responded. */
export async function getMyResponse(
  access: ProjectAccess,
  updateId: string,
): Promise<MyResponse | null> {
  const [row] = await access.db.select(
    response,
    and(eq(response.updateId, updateId), eq(response.userId, access.user.id)),
  );
  return row
    ? {
        rating: row.rating as Rating,
        comment: row.comment,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      }
    : null;
}

/**
 * Records a stakeholder's rating of a published update. Each stakeholder has
 * one response per update; responding again changes it. Leaving `comment`
 * out keeps the existing comment, so a rating is one tap.
 */
export async function respond(
  access: ProjectAccess,
  updateId: string,
  input: { rating: string; comment?: string },
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!can(access.facts, "response:submit")) {
    return {
      ok: false,
      error: access.facts.projectArchived
        ? "This project is archived."
        : "Only the project's stakeholders can respond to updates.",
    };
  }
  if (!ratingNames.includes(input.rating as Rating)) {
    return { ok: false, error: "Choose On track, At risk or Off track." };
  }
  const comment =
    input.comment === undefined ? undefined : input.comment.trim() || null;
  if (comment && comment.length > maxCommentLength) {
    return {
      ok: false,
      error: `Keep your comment to ${maxCommentLength.toLocaleString("en")} characters or fewer.`,
    };
  }
  // Only published updates on this project can be answered; never drafts.
  if (!(await getPublished(access, updateId))) {
    return { ok: false, error: "That update wasn't found." };
  }

  await access.db
    .insert(response, {
      updateId,
      userId: access.user.id,
      rating: input.rating,
      comment: comment ?? null,
    })
    .onConflictDoUpdate({
      target: [response.updateId, response.userId],
      set: {
        rating: input.rating,
        ...(comment === undefined ? {} : { comment }),
        updatedAt: sql`now()`,
      },
    });
  return { ok: true };
}
