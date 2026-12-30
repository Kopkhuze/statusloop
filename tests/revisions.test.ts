import { asc, eq } from "drizzle-orm";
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
import { project, projectUpdate, updateRevision } from "@/db/schema";
import { requireProjectPermission } from "@/lib/access";
import {
  editPublished,
  getPublished,
  listRevisions,
  publishUpdate,
} from "@/lib/updates";

import { fixtures, sessionFor } from "./fixtures";

const { getSession } = vi.hoisted(() => ({ getSession: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

const f = fixtures("rev");
let orgId: string;
let people: Record<"admin" | "lead" | "colead" | "stakeholder", string>;
let projectId: string;
let updateId: string;

const accessAs = async (userId: string) => {
  getSession.mockResolvedValue(sessionFor(userId, orgId));
  return requireProjectPermission(projectId, "project:view", "/");
};

const original = {
  doneThisWeek: "Shipped login",
  nextWeek: "Projects",
  risksBlockers: "",
};

const revisionsInDb = () =>
  db
    .select()
    .from(updateRevision)
    .where(eq(updateRevision.updateId, updateId))
    .orderBy(asc(updateRevision.revisionNumber));

const row = async () =>
  (
    await db.select().from(projectUpdate).where(eq(projectUpdate.id, updateId))
  )[0];

beforeAll(async () => {
  orgId = await f.org("Acme");
  people = {
    admin: await f.person("Ada Admin", [[orgId, "admin"]]),
    lead: await f.person("Lee Lead", [[orgId, "lead"]]),
    colead: await f.person("Col Colead", [[orgId, "lead"]]),
    stakeholder: await f.person("Sid Stakeholder", [[orgId, "stakeholder"]]),
  };
});

beforeEach(async () => {
  projectId = await f.project(orgId, "Apollo", [
    [people.lead, "lead"],
    [people.colead, "lead"],
    [people.stakeholder, "stakeholder"],
  ]);
  const published = await publishUpdate(
    await accessAs(people.lead),
    null,
    original,
  );
  if (!published.ok) throw new Error(published.error);
  updateId = published.updateId;
});

afterAll(async () => {
  await f.cleanup();
  await client.end();
});

describe("editPublished", () => {
  it("saves the content from before each edit as the next revision", async () => {
    const first = { ...original, nextWeek: "Projects and members" };
    expect(
      await editPublished(await accessAs(people.lead), updateId, first),
    ).toEqual({
      ok: true,
      changed: true,
    });
    const second = { ...first, risksBlockers: "Hiring" };
    expect(
      await editPublished(await accessAs(people.colead), updateId, second),
    ).toEqual({
      ok: true,
      changed: true,
    });

    const revisions = await revisionsInDb();
    expect(revisions).toEqual([
      expect.objectContaining({
        revisionNumber: 1,
        ...original,
        editedBy: people.lead,
        orgId,
      }),
      expect.objectContaining({
        revisionNumber: 2,
        ...first,
        editedBy: people.colead,
      }),
    ]);
    expect(await row()).toMatchObject({ ...second, editedBy: people.colead });
    expect((await row()).editedAt).toBeInstanceOf(Date);
  });

  it("saves no revision when nothing changed", async () => {
    const result = await editPublished(await accessAs(people.lead), updateId, {
      ...original,
      doneThisWeek: "  Shipped login  ",
    });
    expect(result).toEqual({ ok: true, changed: false });
    expect(await revisionsInDb()).toEqual([]);
    expect((await row()).editedAt).toBeNull();
  });

  it("still requires Done this week and Next week", async () => {
    const result = await editPublished(await accessAs(people.lead), updateId, {
      ...original,
      nextWeek: "",
    });
    expect(result).toMatchObject({ ok: false, field: "nextWeek" });
    expect(await revisionsInDb()).toEqual([]);
  });

  it("rolls back the edit if the revision can't be saved", async () => {
    // With one revision already there, the edit saves revision 2, which is
    // taken, so the insert fails.
    await db.insert(updateRevision).values({
      orgId,
      updateId,
      revisionNumber: 2,
      ...original,
      editedBy: people.lead,
    });

    await expect(
      editPublished(await accessAs(people.lead), updateId, {
        ...original,
        nextWeek: "Changed",
      }),
    ).rejects.toThrow();
    expect(await row()).toMatchObject({ nextWeek: "Projects", editedAt: null });
  });

  it("numbers revisions correctly when two leads edit at once", async () => {
    const [a, b] = await Promise.all([
      editPublished(await accessAs(people.lead), updateId, {
        ...original,
        nextWeek: "A",
      }),
      editPublished(await accessAs(people.colead), updateId, {
        ...original,
        nextWeek: "B",
      }),
    ]);
    expect(a).toMatchObject({ ok: true, changed: true });
    expect(b).toMatchObject({ ok: true, changed: true });
    expect((await revisionsInDb()).map((r) => r.revisionNumber)).toEqual([
      1, 2,
    ]);
  });

  it.each(["stakeholder", "admin"] as const)(
    "refuses a project %s",
    async (who) => {
      const result = await editPublished(
        await accessAs(people[who]),
        updateId,
        {
          ...original,
          nextWeek: "Changed",
        },
      );
      expect(result).toMatchObject({ ok: false });
      expect((await row()).nextWeek).toBe("Projects");
    },
  );

  it("refuses on an archived project", async () => {
    await db
      .update(project)
      .set({ archivedAt: new Date() })
      .where(eq(project.id, projectId));
    const result = await editPublished(await accessAs(people.lead), updateId, {
      ...original,
      nextWeek: "Changed",
    });
    expect(result).toMatchObject({ ok: false });
  });
});

describe("listRevisions", () => {
  it("shows previous versions, newest first, to everyone who can view the update", async () => {
    await editPublished(await accessAs(people.lead), updateId, {
      ...original,
      nextWeek: "v2",
    });
    await editPublished(await accessAs(people.colead), updateId, {
      ...original,
      nextWeek: "v3",
    });

    for (const who of ["stakeholder", "admin", "lead"] as const) {
      const access = await accessAs(people[who]);
      const revisions = await listRevisions(access, updateId);
      expect(
        revisions.map((r) => [r.revisionNumber, r.nextWeek, r.replacedBy]),
      ).toEqual([
        [2, "v2", "Col Colead"],
        [1, "Projects", "Lee Lead"],
      ]);
      expect(await getPublished(access, updateId)).toMatchObject({
        nextWeek: "v3",
      });
    }
  });
});
