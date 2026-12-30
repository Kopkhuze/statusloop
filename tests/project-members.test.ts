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
import { projectMember } from "@/db/schema";
import { requireProjectPermission } from "@/lib/access";
import type { Action } from "@/lib/permissions";
import { addProjectMember, listAddableMembers } from "@/lib/project-members";

import { fixtures, sessionFor } from "./fixtures";

const { getSession } = vi.hoisted(() => ({ getSession: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

const f = fixtures("pm");
let orgId: string;
let otherOrgId: string;
let people: Record<
  "admin" | "lead" | "orgLead" | "stakeholder" | "candidate" | "outsider",
  string
>;
let projectId: string;

const accessAs = async (
  userId: string,
  action: Action = "project:manage-members",
) => {
  getSession.mockResolvedValue(sessionFor(userId, orgId));
  return requireProjectPermission(projectId, action, "/");
};

const rowsFor = (userId: string) =>
  db
    .select()
    .from(projectMember)
    .where(
      and(
        eq(projectMember.projectId, projectId),
        eq(projectMember.userId, userId),
      ),
    );

beforeAll(async () => {
  orgId = await f.org("Acme");
  otherOrgId = await f.org("Globex");
  people = {
    admin: await f.person("Ada Admin", [[orgId, "admin"]]),
    lead: await f.person("Lee Lead", [[orgId, "lead"]]),
    orgLead: await f.person("Olu Orglead", [[orgId, "lead"]]),
    stakeholder: await f.person("Sid Stakeholder", [[orgId, "stakeholder"]]),
    candidate: await f.person("Cam Candidate", [[orgId, "stakeholder"]]),
    outsider: await f.person("Otto Outsider", [[otherOrgId, "admin"]]),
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

describe("listAddableMembers", () => {
  it("lists org members not on the project, and who may lead", async () => {
    const candidates = await listAddableMembers(await accessAs(people.lead));
    expect(candidates.map((c) => [c.name, c.canLead])).toEqual([
      ["Ada Admin", true],
      ["Cam Candidate", false],
      ["Olu Orglead", true],
    ]);
  });
});

describe("addProjectMember", () => {
  it.each(["lead", "admin"] as const)(
    "lets a project lead or org admin (%s) add someone",
    async (who) => {
      const result = await addProjectMember(
        await accessAs(people[who]),
        people.candidate,
        "stakeholder",
      );
      expect(result).toEqual({ ok: true });
      expect(await rowsFor(people.candidate)).toEqual([
        expect.objectContaining({
          projectRole: "stakeholder",
          removedAt: null,
          orgId,
        }),
      ]);
    },
  );

  it("refuses a project stakeholder, who can't even load the page for it", async () => {
    await expect(accessAs(people.stakeholder)).rejects.toMatchObject({
      digest: expect.stringContaining("404"),
    });
  });

  it("allows several leads", async () => {
    const access = await accessAs(people.lead);
    expect(await addProjectMember(access, people.orgLead, "lead")).toEqual({
      ok: true,
    });
    expect(await addProjectMember(access, people.admin, "lead")).toEqual({
      ok: true,
    });
    const leads = await db
      .select()
      .from(projectMember)
      .where(
        and(
          eq(projectMember.projectId, projectId),
          eq(projectMember.projectRole, "lead"),
        ),
      );
    expect(leads).toHaveLength(3);
  });

  it("won't make a stakeholder-role org member a project lead", async () => {
    const result = await addProjectMember(
      await accessAs(people.lead),
      people.candidate,
      "lead",
    );
    expect(result).toEqual({
      ok: false,
      error: "Only organization admins and leads can be project leads.",
    });
    expect(await rowsFor(people.candidate)).toEqual([]);
  });

  it("reuses the row of someone removed earlier, with the new role", async () => {
    await db
      .update(projectMember)
      .set({ removedAt: new Date() })
      .where(
        and(
          eq(projectMember.projectId, projectId),
          eq(projectMember.userId, people.stakeholder),
        ),
      );

    const access = await accessAs(people.lead);
    expect(await listAddableMembers(access)).toContainEqual(
      expect.objectContaining({ userId: people.stakeholder }),
    );
    expect(
      await addProjectMember(access, people.stakeholder, "stakeholder"),
    ).toEqual({ ok: true });
    const rows = await rowsFor(people.stakeholder);
    expect(rows).toHaveLength(1);
    expect(rows[0].removedAt).toBeNull();
  });

  it("refuses someone already on the project", async () => {
    const result = await addProjectMember(
      await accessAs(people.lead),
      people.stakeholder,
      "stakeholder",
    );
    expect(result).toMatchObject({
      ok: false,
      error: "They're already on this project.",
    });
  });

  it("refuses someone from another organization", async () => {
    const result = await addProjectMember(
      await accessAs(people.lead),
      people.outsider,
      "stakeholder",
    );
    expect(result).toMatchObject({
      ok: false,
      error: "That person isn't in this organization.",
    });
    expect(await rowsFor(people.outsider)).toEqual([]);
  });

  it("refuses roles other than lead and stakeholder", async () => {
    const result = await addProjectMember(
      await accessAs(people.lead),
      people.candidate,
      "admin",
    );
    expect(result).toMatchObject({ ok: false });
  });

  it("refuses changes on an archived project", async () => {
    projectId = await f.project(orgId, "Old", [[people.lead, "lead"]], {
      archived: true,
    });
    // The lead can still view it, but not change its members.
    const access = await accessAs(people.lead, "project:view");
    expect(
      await addProjectMember(access, people.candidate, "stakeholder"),
    ).toMatchObject({ ok: false });
  });
});
