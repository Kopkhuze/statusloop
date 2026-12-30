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
import type { Action } from "@/lib/permissions";
import {
  createDraft,
  getDraft,
  listDrafts,
  maxSectionLength,
  saveDraft,
} from "@/lib/updates";

import { fixtures, sessionFor } from "./fixtures";

const { getSession } = vi.hoisted(() => ({ getSession: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

const f = fixtures("draft");
let orgId: string;
let otherOrgId: string;
let people: Record<
  "admin" | "lead" | "colead" | "stakeholder" | "outsider",
  string
>;
let projectId: string;
let otherProjectId: string;

const accessAs = async (
  userId: string,
  options: { project?: string; org?: string; action?: Action } = {},
) => {
  getSession.mockResolvedValue(sessionFor(userId, options.org ?? orgId));
  return requireProjectPermission(
    options.project ?? projectId,
    options.action ?? "project:view",
    "/",
  );
};

const empty = { doneThisWeek: "", nextWeek: "", risksBlockers: "" };
const notFound = { digest: expect.stringContaining("404") };

async function draftBy(userId: string, sections = empty) {
  const result = await createDraft(await accessAs(userId), sections);
  if (!result.ok) throw new Error(result.error);
  return result.updateId;
}

beforeAll(async () => {
  orgId = await f.org("Acme");
  otherOrgId = await f.org("Globex");
  people = {
    admin: await f.person("Ada Admin", [[orgId, "admin"]]),
    lead: await f.person("Lee Lead", [[orgId, "lead"]]),
    colead: await f.person("Col Colead", [[orgId, "lead"]]),
    stakeholder: await f.person("Sid Stakeholder", [[orgId, "stakeholder"]]),
    outsider: await f.person("Otto Outsider", [[otherOrgId, "admin"]]),
  };
});

beforeEach(async () => {
  projectId = await f.project(orgId, "Apollo", [
    [people.lead, "lead"],
    [people.colead, "lead"],
    [people.stakeholder, "stakeholder"],
  ]);
  otherProjectId = await f.project(otherOrgId, "Theirs", [
    [people.outsider, "lead"],
  ]);
});

afterAll(async () => {
  await f.cleanup();
  await client.end();
});

describe("project leads", () => {
  it("save a draft with every section empty", async () => {
    const id = await draftBy(people.lead);
    const [row] = await db
      .select()
      .from(projectUpdate)
      .where(eq(projectUpdate.id, id));
    expect(row).toMatchObject({
      orgId,
      projectId,
      authorId: people.lead,
      doneThisWeek: "",
      publishedAt: null,
    });
  });

  it("see the project's drafts", async () => {
    const id = await draftBy(people.lead, {
      ...empty,
      doneThisWeek: "Shipped login",
    });
    const drafts = await listDrafts(await accessAs(people.colead));
    expect(drafts).toEqual([
      expect.objectContaining({
        id,
        doneThisWeek: "Shipped login",
        authorName: "Lee Lead",
      }),
    ]);
  });

  it("can edit any lead's draft, which just overwrites it", async () => {
    const id = await draftBy(people.lead, { ...empty, nextWeek: "Plan" });
    const result = await saveDraft(await accessAs(people.colead), id, {
      ...empty,
      nextWeek: "  Better plan  ",
    });
    expect(result).toEqual({ ok: true });
    const draft = await getDraft(await accessAs(people.lead), id);
    expect(draft).toMatchObject({
      nextWeek: "Better plan",
      authorName: "Lee Lead",
    });
  });

  it("are refused overly long sections", async () => {
    const result = await createDraft(await accessAs(people.lead), {
      ...empty,
      risksBlockers: "x".repeat(maxSectionLength + 1),
    });
    expect(result).toMatchObject({ ok: false, field: "risksBlockers" });
  });

  it("can see but not edit drafts on an archived project", async () => {
    const id = await draftBy(people.lead);
    await db
      .update(project)
      .set({ archivedAt: new Date() })
      .where(eq(project.id, projectId));
    const access = await accessAs(people.lead);
    expect(await listDrafts(access)).toHaveLength(1);
    expect(await saveDraft(access, id, empty)).toMatchObject({ ok: false });
    await expect(
      accessAs(people.lead, { action: "draft:write" }),
    ).rejects.toMatchObject(notFound);
  });
});

describe.each(["stakeholder", "admin"] as const)(
  "a project %s who isn't a lead",
  (who) => {
    it("can't see drafts at all, including by URL", async () => {
      const id = await draftBy(people.lead);
      const access = await accessAs(people[who]);
      expect(await listDrafts(access)).toEqual([]);
      expect(await getDraft(access, id)).toBeNull();
      // The draft pages check these and show not-found.
      await expect(
        accessAs(people[who], { action: "draft:view" }),
      ).rejects.toMatchObject(notFound);
      await expect(
        accessAs(people[who], { action: "draft:write" }),
      ).rejects.toMatchObject(notFound);
    });

    it("can't create or edit drafts", async () => {
      const id = await draftBy(people.lead, { ...empty, nextWeek: "Original" });
      const access = await accessAs(people[who]);
      expect(await createDraft(access, empty)).toMatchObject({ ok: false });
      expect(
        await saveDraft(access, id, { ...empty, nextWeek: "Changed" }),
      ).toMatchObject({
        ok: false,
      });
      const [row] = await db
        .select()
        .from(projectUpdate)
        .where(eq(projectUpdate.id, id));
      expect(row.nextWeek).toBe("Original");
    });
  },
);

describe("other projects and organizations", () => {
  it("can't reach a draft through a different project", async () => {
    const id = await draftBy(people.lead);
    const elsewhere = await f.project(orgId, "Borealis", [
      [people.lead, "lead"],
    ]);
    const access = await accessAs(people.lead, { project: elsewhere });
    expect(await getDraft(access, id)).toBeNull();
    expect(await saveDraft(access, id, empty)).toMatchObject({ ok: false });
  });

  it("can't reach another organization's draft", async () => {
    const theirs = await createDraft(
      await accessAs(people.outsider, {
        project: otherProjectId,
        org: otherOrgId,
      }),
      empty,
    );
    if (!theirs.ok) throw new Error(theirs.error);
    const mine = await accessAs(people.lead);
    expect(await getDraft(mine, theirs.updateId)).toBeNull();
    await expect(
      accessAs(people.lead, { project: otherProjectId }),
    ).rejects.toMatchObject(notFound);
  });
});
