import { and, eq } from "drizzle-orm";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { client, db } from "@/db";
import { project, projectMember, response } from "@/db/schema";
import { requireProjectPermission } from "@/lib/access";
import { getMyResponse, respond } from "@/lib/responses";
import { createDraft, publishUpdate } from "@/lib/updates";

import { fixtures, sessionFor } from "./fixtures";

const { getSession } = vi.hoisted(() => ({ getSession: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

const f = fixtures("resp");
let orgId: string;
let people: Record<"admin" | "lead" | "stakeholder" | "other", string>;
let projectId: string;
let updateId: string;

const accessAs = async (userId: string, onProject = projectId) => {
  getSession.mockResolvedValue(sessionFor(userId, orgId));
  return requireProjectPermission(onProject, "project:view", "/");
};

const sections = { doneThisWeek: "Done", nextWeek: "Next", risksBlockers: "" };

async function published(onProject = projectId) {
  const result = await publishUpdate(
    await accessAs(people.lead, onProject),
    null,
    sections,
  );
  if (!result.ok) throw new Error(result.error);
  return result.updateId;
}

const rowsFor = (userId: string) =>
  db
    .select()
    .from(response)
    .where(and(eq(response.updateId, updateId), eq(response.userId, userId)));

beforeAll(async () => {
  orgId = await f.org("Acme");
  people = {
    admin: await f.person("Ada Admin", [[orgId, "admin"]]),
    lead: await f.person("Lee Lead", [[orgId, "lead"]]),
    stakeholder: await f.person("Sid Stakeholder", [[orgId, "stakeholder"]]),
    other: await f.person("Oli Other", [[orgId, "stakeholder"]]),
  };
});

beforeEach(async () => {
  projectId = await f.project(orgId, "Apollo", [
    [people.lead, "lead"],
    [people.stakeholder, "stakeholder"],
    [people.other, "stakeholder"],
  ]);
  updateId = await published();
});

afterAll(async () => {
  await f.cleanup();
  await client.end();
});

describe("respond", () => {
  it("records a stakeholder's rating with one tap", async () => {
    const access = await accessAs(people.stakeholder);
    expect(await respond(access, updateId, { rating: "at_risk" })).toEqual({
      ok: true,
    });
    expect(await rowsFor(people.stakeholder)).toEqual([
      expect.objectContaining({ rating: "at_risk", comment: null, orgId }),
    ]);
  });

  it("keeps one response per stakeholder, which responding again updates", async () => {
    const access = await accessAs(people.stakeholder);
    await respond(access, updateId, {
      rating: "on_track",
      comment: "Looks good",
    });
    await respond(access, updateId, { rating: "off_track" });

    const rows = await rowsFor(people.stakeholder);
    expect(rows).toHaveLength(1);
    // A new rating on its own keeps the comment.
    expect(rows[0]).toMatchObject({
      rating: "off_track",
      comment: "Looks good",
    });
    expect(rows[0].updatedAt.getTime()).toBeGreaterThan(
      rows[0].createdAt.getTime(),
    );

    await respond(access, updateId, { rating: "off_track", comment: "  " });
    expect((await getMyResponse(access, updateId))?.comment).toBeNull();
  });

  it("stays one response when the same stakeholder responds twice at once", async () => {
    const access = await accessAs(people.stakeholder);
    await Promise.all([
      respond(access, updateId, { rating: "on_track" }),
      respond(access, updateId, { rating: "at_risk" }),
    ]);
    expect(await rowsFor(people.stakeholder)).toHaveLength(1);
  });

  it("keeps each stakeholder's response separate", async () => {
    await respond(await accessAs(people.stakeholder), updateId, {
      rating: "on_track",
    });
    await respond(await accessAs(people.other), updateId, {
      rating: "off_track",
    });
    const all = await db
      .select()
      .from(response)
      .where(eq(response.updateId, updateId));
    expect(all.map((r) => r.rating).sort()).toEqual(["off_track", "on_track"]);
  });

  it.each(["lead", "admin"] as const)("refuses a project %s", async (who) => {
    const result = await respond(await accessAs(people[who]), updateId, {
      rating: "on_track",
    });
    expect(result).toMatchObject({ ok: false });
    expect(await rowsFor(people[who])).toEqual([]);
  });

  it("refuses a stakeholder who was removed from the project", async () => {
    await db
      .update(projectMember)
      .set({ removedAt: new Date() })
      .where(
        and(
          eq(projectMember.projectId, projectId),
          eq(projectMember.userId, people.stakeholder),
        ),
      );
    await expect(accessAs(people.stakeholder)).rejects.toMatchObject({
      digest: expect.stringContaining("404"),
    });
  });

  it("refuses responses to drafts", async () => {
    const draft = await createDraft(await accessAs(people.lead), sections);
    if (!draft.ok) throw new Error(draft.error);
    const result = await respond(
      await accessAs(people.stakeholder),
      draft.updateId,
      {
        rating: "on_track",
      },
    );
    expect(result).toEqual({ ok: false, error: "That update wasn't found." });
  });

  it("refuses responses on an archived project", async () => {
    await db
      .update(project)
      .set({ archivedAt: new Date() })
      .where(eq(project.id, projectId));
    const result = await respond(await accessAs(people.stakeholder), updateId, {
      rating: "on_track",
    });
    expect(result).toEqual({ ok: false, error: "This project is archived." });
  });

  it("refuses an update from another project", async () => {
    const elsewhere = await f.project(orgId, "Borealis", [
      [people.lead, "lead"],
      [people.stakeholder, "stakeholder"],
    ]);
    const theirUpdate = await published(elsewhere);
    // Responding through Apollo to Borealis's update isn't possible.
    const result = await respond(
      await accessAs(people.stakeholder),
      theirUpdate,
      {
        rating: "on_track",
      },
    );
    expect(result).toEqual({ ok: false, error: "That update wasn't found." });
  });

  it("refuses ratings other than the three", async () => {
    const result = await respond(await accessAs(people.stakeholder), updateId, {
      rating: "great",
    });
    expect(result).toMatchObject({ ok: false });
  });
});
