import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { client, db } from "@/db";
import { project, projectMember, projectUpdate, response } from "@/db/schema";
import { requireProjectPermission } from "@/lib/access";
import { getWeeklyTrend } from "@/lib/trend";

import { fixtures, sessionFor } from "./fixtures";

const { getSession } = vi.hoisted(() => ({ getSession: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

const f = fixtures("trend");
let orgId: string;
let people: Record<"lead" | "sid" | "oli" | "removed", string>;
let projectId: string;
let otherProjectId: string;

const accessAs = async (userId: string, onProject = projectId) => {
  getSession.mockResolvedValue(sessionFor(userId, orgId));
  return requireProjectPermission(onProject, "project:view", "/");
};

async function update(onProject: string, publishedAt: string | null) {
  const [row] = await db
    .insert(projectUpdate)
    .values({
      orgId,
      projectId: onProject,
      authorId: people.lead,
      doneThisWeek: "Done",
      nextWeek: "Next",
      publishedAt: publishedAt ? new Date(publishedAt) : null,
    })
    .returning({ id: projectUpdate.id });
  return row.id;
}

const rate = (updateId: string, userId: string, rating: string) =>
  db.insert(response).values({ orgId, updateId, userId, rating });

beforeAll(async () => {
  orgId = await f.org("Acme");
  people = {
    lead: await f.person("Lee Lead", [[orgId, "lead"]]),
    sid: await f.person("Sid Stakeholder", [[orgId, "stakeholder"]]),
    oli: await f.person("Oli Other", [[orgId, "stakeholder"]]),
    removed: await f.person("Rem Removed", [[orgId, "stakeholder"]]),
  };
  const members: [string, "lead" | "stakeholder"][] = [
    [people.lead, "lead"],
    [people.sid, "stakeholder"],
    [people.oli, "stakeholder"],
    [people.removed, "stakeholder"],
  ];
  projectId = await f.project(orgId, "Apollo", members);
  otherProjectId = await f.project(orgId, "Borealis", members);

  // Week 10 of 2026: two updates.
  const w10a = await update(projectId, "2026-03-02T09:00:00Z");
  const w10b = await update(projectId, "2026-03-08T21:00:00Z");
  // Week 11: published, nobody responded.
  await update(projectId, "2026-03-09T09:00:00Z");
  // Week 12: nothing. Week 13: one update.
  const w13 = await update(projectId, "2026-03-23T09:00:00Z");
  // A draft, which doesn't count, with a stray rating on it.
  const draft = await update(projectId, null);
  // Another project's update the same week.
  const theirs = await update(otherProjectId, "2026-03-02T10:00:00Z");

  await rate(w10a, people.sid, "on_track");
  await rate(w10b, people.sid, "at_risk");
  await rate(w10b, people.oli, "on_track");
  await rate(w13, people.removed, "off_track");
  await rate(w13, people.oli, "on_track");
  await rate(draft, people.sid, "off_track");
  await rate(theirs, people.sid, "off_track");

  // Oli later changed their week 13 rating; the current one counts.
  await db
    .update(response)
    .set({ rating: "at_risk" })
    .where(and(eq(response.updateId, w13), eq(response.userId, people.oli)));
  // Rem was removed from the project after responding.
  await db
    .update(projectMember)
    .set({ removedAt: new Date() })
    .where(
      and(
        eq(projectMember.projectId, projectId),
        eq(projectMember.userId, people.removed),
      ),
    );
});

afterAll(async () => {
  await f.cleanup();
  await client.end();
});

const expected = [
  {
    year: 2026,
    week: 10,
    monday: "2026-03-02",
    on_track: 2,
    at_risk: 1,
    off_track: 0,
  },
  {
    year: 2026,
    week: 11,
    monday: "2026-03-09",
    on_track: 0,
    at_risk: 0,
    off_track: 0,
  },
  {
    year: 2026,
    week: 12,
    monday: "2026-03-16",
    on_track: 0,
    at_risk: 0,
    off_track: 0,
  },
  {
    year: 2026,
    week: 13,
    monday: "2026-03-23",
    on_track: 0,
    at_risk: 1,
    off_track: 1,
  },
];

describe("getWeeklyTrend", () => {
  it("returns one row per week from published updates, with current ratings and removed members' responses", async () => {
    expect(await getWeeklyTrend(await accessAs(people.sid))).toEqual(expected);
  });

  it("only counts the project's own updates", async () => {
    const theirs = await getWeeklyTrend(
      await accessAs(people.sid, otherProjectId),
    );
    expect(theirs).toEqual([
      {
        year: 2026,
        week: 10,
        monday: "2026-03-02",
        on_track: 0,
        at_risk: 0,
        off_track: 1,
      },
    ]);
  });

  it("still returns an archived project's data", async () => {
    await db
      .update(project)
      .set({ archivedAt: new Date() })
      .where(eq(project.id, projectId));
    expect(await getWeeklyTrend(await accessAs(people.lead))).toEqual(expected);
  });

  it("returns nothing for a project without published updates", async () => {
    const empty = await f.project(orgId, "Empty", [[people.lead, "lead"]]);
    expect(await getWeeklyTrend(await accessAs(people.lead, empty))).toEqual(
      [],
    );
  });
});
