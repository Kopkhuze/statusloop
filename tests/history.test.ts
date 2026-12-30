import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { client, db } from "@/db";
import { projectUpdate, response } from "@/db/schema";
import { requireProjectPermission } from "@/lib/access";
import { listHistory } from "@/lib/history";

import { fixtures, sessionFor } from "./fixtures";

const { getSession } = vi.hoisted(() => ({ getSession: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

const f = fixtures("hist");
let orgId: string;
let people: Record<"lead" | "stakeholder" | "other" | "bystander", string>;
let projectId: string;
const publishedIds: string[] = [];

const accessAs = async (userId: string) => {
  getSession.mockResolvedValue(sessionFor(userId, orgId));
  return requireProjectPermission(projectId, "project:view", "/");
};

beforeAll(async () => {
  orgId = await f.org("Acme");
  people = {
    lead: await f.person("Lee Lead", [[orgId, "lead"]]),
    stakeholder: await f.person("Sid Stakeholder", [[orgId, "stakeholder"]]),
    other: await f.person("Oli Other", [[orgId, "stakeholder"]]),
    bystander: await f.person("Bea Bystander", [[orgId, "stakeholder"]]),
  };
  projectId = await f.project(orgId, "Apollo", [
    [people.lead, "lead"],
    [people.stakeholder, "stakeholder"],
    [people.other, "stakeholder"],
  ]);

  // 23 published updates, one a day, except the newest three which share a
  // publish time; plus two drafts.
  const base = Date.UTC(2026, 0, 1);
  for (let i = 0; i < 23; i++) {
    const day = Math.min(i, 20);
    const [row] = await db
      .insert(projectUpdate)
      .values({
        orgId,
        projectId,
        authorId: people.lead,
        doneThisWeek: `Week ${i}`,
        nextWeek: "More",
        publishedAt: new Date(base + day * 86_400_000),
      })
      .returning({ id: projectUpdate.id });
    publishedIds.push(row.id);
  }
  await db.insert(projectUpdate).values([
    { orgId, projectId, authorId: people.lead, doneThisWeek: "Draft A" },
    { orgId, projectId, authorId: people.lead, doneThisWeek: "Draft B" },
  ]);

  // Ratings on the newest-but-one update (Week 21) and the oldest (Week 0).
  await db.insert(response).values([
    {
      orgId,
      updateId: publishedIds[21],
      userId: people.stakeholder,
      rating: "on_track",
    },
    {
      orgId,
      updateId: publishedIds[21],
      userId: people.other,
      rating: "off_track",
    },
    {
      orgId,
      updateId: publishedIds[0],
      userId: people.stakeholder,
      rating: "at_risk",
    },
  ]);
});

afterAll(async () => {
  await f.cleanup();
  await client.end();
});

async function allPages(userId: string) {
  const access = await accessAs(userId);
  const pages = [];
  let cursor: string | null = null;
  do {
    const page = await listHistory(access, cursor);
    pages.push(page.items);
    cursor = page.nextCursor;
  } while (cursor);
  return pages;
}

describe("listHistory", () => {
  it("pages through every published update, 10 at a time, newest first", async () => {
    const pages = await allPages(people.stakeholder);
    expect(pages.map((p) => p.length)).toEqual([10, 10, 3]);

    const all = pages.flat();
    expect(new Set(all.map((u) => u.id)).size).toBe(23);
    expect(all.at(-1)?.doneThisWeek).toBe("Week 0");
    const times = all.map((u) => u.publishedAt!.getTime());
    expect(times).toEqual([...times].sort((a, b) => b - a));
  });

  it("never includes drafts", async () => {
    const all = (await allPages(people.lead)).flat();
    expect(all.map((u) => u.doneThisWeek)).not.toContain("Draft A");
    expect(all.every((u) => u.publishedAt !== null)).toBe(true);
  });

  it("gives each update rating counts matching its responses", async () => {
    const all = (await allPages(people.stakeholder)).flat();
    const byId = new Map(all.map((u) => [u.id, u.counts]));
    expect(byId.get(publishedIds[21])).toEqual({
      on_track: 1,
      at_risk: 0,
      off_track: 1,
    });
    expect(byId.get(publishedIds[0])).toEqual({
      on_track: 0,
      at_risk: 1,
      off_track: 0,
    });
    expect(byId.get(publishedIds[5])).toEqual({
      on_track: 0,
      at_risk: 0,
      off_track: 0,
    });

    const rows = await db
      .select()
      .from(response)
      .where(eq(response.orgId, orgId));
    const total = all.reduce(
      (n, u) => n + u.counts.on_track + u.counts.at_risk + u.counts.off_track,
      0,
    );
    expect(total).toBe(rows.length);
  });

  it("starts from the beginning for a cursor it can't read", async () => {
    const page = await listHistory(await accessAs(people.lead), "nonsense");
    expect(page.items).toHaveLength(10);
  });

  it("isn't available to someone who can't view the project", async () => {
    await expect(accessAs(people.bystander)).rejects.toMatchObject({
      digest: expect.stringContaining("404"),
    });
  });
});
