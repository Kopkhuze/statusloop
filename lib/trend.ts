import { and, asc, eq, inArray, isNotNull } from "drizzle-orm";

import { projectUpdate, response } from "@/db/schema";
import type { ProjectAccess } from "@/lib/access";
import { can } from "@/lib/permissions";
import { ratingNames, type Rating } from "@/lib/ratings";

// Stakeholder ratings per ISO week of the updates' publish dates, for the
// trend chart. Weeks run Monday to Sunday in UTC.

export type IsoWeek = {
  /** The ISO week-numbering year, which can differ from the calendar year. */
  year: number;
  week: number;
  /** The week's Monday as YYYY-MM-DD. */
  monday: string;
};

export type TrendRow = IsoWeek & Record<Rating, number>;

const dayMs = 86_400_000;

/** The ISO week a moment falls in, in UTC. */
export function isoWeek(date: Date): IsoWeek {
  const day = Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate(),
  );
  const weekday = (new Date(day).getUTCDay() + 6) % 7; // Monday = 0
  const monday = day - weekday * dayMs;
  // The week belongs to the year its Thursday is in.
  const thursday = new Date(monday + 3 * dayMs);
  const year = thursday.getUTCFullYear();
  // Week 1 is the week with 4 January in it.
  const jan4 = Date.UTC(year, 0, 4);
  const week1Monday = jan4 - ((new Date(jan4).getUTCDay() + 6) % 7) * dayMs;
  return {
    year,
    week: Math.round((monday - week1Monday) / (7 * dayMs)) + 1,
    monday: new Date(monday).toISOString().slice(0, 10),
  };
}

/**
 * Groups ratings by the ISO week of their update's publish date. Several
 * updates in a week count together, and weeks without updates between the
 * first and last are included with zero counts so the time axis is even.
 */
export function groupByWeek(
  updates: { id: string; publishedAt: Date }[],
  ratings: { updateId: string; rating: Rating }[],
): TrendRow[] {
  if (updates.length === 0) {
    return [];
  }
  const weekOfUpdate = new Map(
    updates.map((u) => [u.id, isoWeek(u.publishedAt).monday]),
  );
  const mondays = [...weekOfUpdate.values()].sort();
  const first = Date.parse(mondays[0]);
  const last = Date.parse(mondays[mondays.length - 1]);

  const rows = new Map<string, TrendRow>();
  for (let monday = first; monday <= last; monday += 7 * dayMs) {
    const week = isoWeek(new Date(monday));
    rows.set(week.monday, { ...week, on_track: 0, at_risk: 0, off_track: 0 });
  }
  for (const { updateId, rating } of ratings) {
    const monday = weekOfUpdate.get(updateId);
    if (monday && ratingNames.includes(rating)) {
      rows.get(monday)![rating] += 1;
    }
  }
  return [...rows.values()];
}

/**
 * The project's weekly rating trend. Uses published updates only, each
 * stakeholder's current rating, and responses from people since removed.
 * Archived projects still return their data.
 */
export async function getWeeklyTrend(
  access: ProjectAccess,
): Promise<TrendRow[]> {
  if (!can(access.facts, "project:view")) {
    return [];
  }
  const updates = await access.db
    .select(
      projectUpdate,
      and(
        eq(projectUpdate.projectId, access.project.id),
        isNotNull(projectUpdate.publishedAt),
      ),
    )
    .orderBy(asc(projectUpdate.publishedAt));
  if (updates.length === 0) {
    return [];
  }
  const ratings = await access.db.select(
    response,
    inArray(
      response.updateId,
      updates.map((u) => u.id),
    ),
  );
  return groupByWeek(
    updates.map((u) => ({ id: u.id, publishedAt: u.publishedAt! })),
    ratings.map((r) => ({ updateId: r.updateId, rating: r.rating as Rating })),
  );
}
