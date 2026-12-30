import { eq } from "drizzle-orm";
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
import { project, projectUpdate } from "@/db/schema";
import { requireProjectPermission } from "@/lib/access";
import {
  checkPublishable,
  createDraft,
  getDraft,
  listDrafts,
  listPublished,
  publishUpdate,
  saveDraft,
} from "@/lib/updates";

import { fixtures, sessionFor } from "./fixtures";

const { getSession } = vi.hoisted(() => ({ getSession: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

const f = fixtures("pub");
let orgId: string;
let people: Record<"admin" | "lead" | "stakeholder" | "bystander", string>;
let projectId: string;

const accessAs = async (userId: string) => {
  getSession.mockResolvedValue(sessionFor(userId, orgId));
  return requireProjectPermission(projectId, "project:view", "/");
};

const full = {
  doneThisWeek: "Shipped the login page",
  nextWeek: "Start on projects",
  risksBlockers: "",
};

async function draft(sections = full) {
  const result = await createDraft(await accessAs(people.lead), sections);
  if (!result.ok) throw new Error(result.error);
  return result.updateId;
}

beforeAll(async () => {
  orgId = await f.org("Acme");
  people = {
    admin: await f.person("Ada Admin", [[orgId, "admin"]]),
    lead: await f.person("Lee Lead", [[orgId, "lead"]]),
    stakeholder: await f.person("Sid Stakeholder", [[orgId, "stakeholder"]]),
    bystander: await f.person("Bea Bystander", [[orgId, "stakeholder"]]),
  };
});

beforeEach(async () => {
  projectId = await f.project(orgId, "Apollo", [
    [people.lead, "lead"],
    [people.stakeholder, "stakeholder"],
  ]);
});

afterAll(async () => {
  await f.cleanup();
  await client.end();
});

describe("checkPublishable", () => {
  it("says which required section is missing", () => {
    expect(checkPublishable({ ...full, doneThisWeek: "  " })).toEqual({
      ok: false,
      field: "doneThisWeek",
      error: 'Fill in "Done this week" to publish.',
    });
    expect(checkPublishable({ ...full, nextWeek: "" })).toMatchObject({
      ok: false,
      field: "nextWeek",
    });
  });

  it("allows empty risks and blockers", () => {
    expect(checkPublishable(full)).toEqual({ ok: true });
  });
});

describe("publishUpdate", () => {
  it("publishes a draft with the form's latest content", async () => {
    const id = await draft({ ...full, nextWeek: "" });
    const before = Date.now();
    const result = await publishUpdate(await accessAs(people.lead), id, full);
    expect(result).toEqual({ ok: true, updateId: id });

    const [row] = await db
      .select()
      .from(projectUpdate)
      .where(eq(projectUpdate.id, id));
    expect(row.nextWeek).toBe("Start on projects");
    expect(row.publishedAt!.getTime()).toBeGreaterThanOrEqual(before - 1000);
  });

  it("refuses an empty required section and leaves it a draft", async () => {
    const id = await draft();
    const result = await publishUpdate(await accessAs(people.lead), id, {
      ...full,
      doneThisWeek: "",
    });
    expect(result).toMatchObject({ ok: false, field: "doneThisWeek" });
    expect(await getDraft(await accessAs(people.lead), id)).not.toBeNull();
  });

  it("can publish a new update straight away", async () => {
    const result = await publishUpdate(await accessAs(people.lead), null, full);
    if (!result.ok) throw new Error(result.error);
    const published = await listPublished(await accessAs(people.lead));
    expect(published.map((u) => u.id)).toEqual([result.updateId]);
  });

  it("can't be undone: a published update stays published", async () => {
    const id = await draft();
    const access = await accessAs(people.lead);
    await publishUpdate(access, id, full);

    expect(
      await saveDraft(access, id, { ...full, nextWeek: "Changed" }),
    ).toMatchObject({
      ok: false,
    });
    expect(await publishUpdate(access, id, full)).toMatchObject({ ok: false });
    expect(await getDraft(access, id)).toBeNull();
    expect(await listDrafts(access)).toEqual([]);
    const [row] = await db
      .select()
      .from(projectUpdate)
      .where(eq(projectUpdate.id, id));
    expect(row.publishedAt).not.toBeNull();
    expect(row.nextWeek).toBe(full.nextWeek);
  });

  it.each(["stakeholder", "admin"] as const)(
    "refuses a project %s",
    async (who) => {
      const id = await draft();
      expect(
        await publishUpdate(await accessAs(people[who]), id, full),
      ).toMatchObject({
        ok: false,
      });
      const [row] = await db
        .select()
        .from(projectUpdate)
        .where(eq(projectUpdate.id, id));
      expect(row.publishedAt).toBeNull();
    },
  );

  it("refuses on an archived project", async () => {
    const id = await draft();
    await db
      .update(project)
      .set({ archivedAt: new Date() })
      .where(eq(project.id, projectId));
    expect(
      await publishUpdate(await accessAs(people.lead), id, full),
    ).toMatchObject({
      ok: false,
    });
  });
});

describe("listPublished", () => {
  it("shows everyone on the project published updates, newest first, and never drafts", async () => {
    const access = await accessAs(people.lead);
    const first = await draft({ ...full, doneThisWeek: "First" });
    await publishUpdate(access, first, { ...full, doneThisWeek: "First" });
    const second = await draft({ ...full, doneThisWeek: "Second" });
    await publishUpdate(access, second, { ...full, doneThisWeek: "Second" });
    await draft({ ...full, doneThisWeek: "Still a draft" });

    for (const who of ["lead", "stakeholder", "admin"] as const) {
      const published = await listPublished(await accessAs(people[who]));
      expect(published.map((u) => u.doneThisWeek)).toEqual(["Second", "First"]);
      expect(published[0]).toMatchObject({ authorName: "Lee Lead" });
    }
  });

  it("isn't available to someone who can't view the project", async () => {
    await expect(accessAs(people.bystander)).rejects.toMatchObject({
      digest: expect.stringContaining("404"),
    });
  });
});
