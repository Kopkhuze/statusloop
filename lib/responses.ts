import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";

import { db } from "@/db";
import { projectMember, response, user } from "@/db/schema";
import type { ProjectAccess } from "@/lib/access";
import { notifyResponseReceived } from "@/lib/notifications";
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

  // The response and, for a first response, the leads' notifications are
  // saved together.
  await access.db.transaction(async (tx) => {
    const [saved] = await tx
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
      })
      // xmax is 0 only for a row this statement inserted, not one it updated.
      .returning({ id: response.id, isNew: sql<boolean>`xmax = 0` });
    if (saved.isNew) {
      await notifyResponseReceived(tx, {
        actorId: access.user.id,
        projectId: access.project.id,
        updateId,
        responseId: saved.id,
      });
    }
  });
  return { ok: true };
}

export type ResponseItem = {
  userId: string;
  name: string;
  rating: Rating;
  comment: string | null;
  createdAt: Date;
  updatedAt: Date;
  edited: boolean;
};

export type RatingCounts = Record<Rating, number>;

export type UpdateResponses = {
  counts: RatingCounts;
  responses: ResponseItem[];
  /** Active stakeholders who haven't responded; only for the project's leads. */
  notResponded: { userId: string; name: string }[] | null;
};

export const countRatings = (ratings: Rating[]): RatingCounts => {
  const counts: RatingCounts = { on_track: 0, at_risk: 0, off_track: 0 };
  for (const rating of ratings) {
    counts[rating] += 1;
  }
  return counts;
};

/**
 * The responses to a published update, newest first, including those from
 * people since removed from the project.
 */
export async function listResponses(
  access: ProjectAccess,
  updateId: string,
): Promise<UpdateResponses | null> {
  if (!(await getPublished(access, updateId))) {
    return null;
  }
  const rows = await access.db
    .select(response, eq(response.updateId, updateId))
    .orderBy(desc(response.updatedAt));

  const showMissing = can(access.facts, "response:view-missing");
  const stakeholders = showMissing
    ? await access.db.select(
        projectMember,
        and(
          eq(projectMember.projectId, access.project.id),
          eq(projectMember.projectRole, "stakeholder"),
          isNull(projectMember.removedAt),
        ),
      )
    : [];

  const userIds = [
    ...new Set([...rows, ...stakeholders].map((row) => row.userId)),
  ];
  // Names of the people who responded or are on the project.
  const people = userIds.length
    ? await db
        .select({ id: user.id, name: user.name })
        .from(user)
        .where(inArray(user.id, userIds))
    : [];
  const names = new Map(people.map((p) => [p.id, p.name]));
  const nameOf = (id: string) => names.get(id) ?? "Unknown";

  const responses = rows.map((row) => ({
    userId: row.userId,
    name: nameOf(row.userId),
    rating: row.rating as Rating,
    comment: row.comment,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    edited: row.updatedAt.getTime() > row.createdAt.getTime(),
  }));
  const responded = new Set(rows.map((row) => row.userId));

  return {
    counts: countRatings(responses.map((r) => r.rating)),
    responses,
    notResponded: showMissing
      ? stakeholders
          .filter((s) => !responded.has(s.userId))
          .map((s) => ({ userId: s.userId, name: nameOf(s.userId) }))
          .sort((a, b) => a.name.localeCompare(b.name))
      : null,
  };
}
