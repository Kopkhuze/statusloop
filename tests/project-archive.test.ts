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
import { project, projectMember } from "@/db/schema";
import { requireOrgAccess, requireProjectPermission } from "@/lib/access";
import type { Action } from "@/lib/permissions";
import { addProjectMember, removeProjectMember } from "@/lib/project-members";
import { archiveProject, listProjects, unarchiveProject } from "@/lib/projects";

import { fixtures, sessionFor } from "./fixtures";

const { getSession } = vi.hoisted(() => ({ getSession: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

const f = fixtures("arch");
let orgId: string;
let people: Record<
  "admin" | "lead" | "colead" | "stakeholder" | "spare",
  string
>;
let projectId: string;

const signIn = (userId: string) =>
  getSession.mockResolvedValue(sessionFor(userId, orgId));

const accessAs = async (userId: string, action: Action = "project:view") => {
  signIn(userId);
  return requireProjectPermission(projectId, action, "/");
};

const notFound = { digest: expect.stringContaining("404") };

const memberRow = async (userId: string) =>
  (
    await db
      .select()
      .from(projectMember)
      .where(
        and(
          eq(projectMember.projectId, projectId),
          eq(projectMember.userId, userId),
        ),
      )
  )[0];

beforeAll(async () => {
  orgId = await f.org("Acme");
  people = {
    admin: await f.person("Ada Admin", [[orgId, "admin"]]),
    lead: await f.person("Lee Lead", [[orgId, "lead"]]),
    colead: await f.person("Col Colead", [[orgId, "lead"]]),
    stakeholder: await f.person("Sid Stakeholder", [[orgId, "stakeholder"]]),
    spare: await f.person("Spa Spare", [[orgId, "stakeholder"]]),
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

describe("removeProjectMember", () => {
  it("removes someone, who then can't open the project, but keeps their row", async () => {
    expect(
      await removeProjectMember(
        await accessAs(people.lead),
        people.stakeholder,
      ),
    ).toEqual({
      ok: true,
    });
    expect((await memberRow(people.stakeholder)).removedAt).toBeInstanceOf(
      Date,
    );
    await expect(accessAs(people.stakeholder)).rejects.toMatchObject(notFound);
  });

  it("lets an org admin remove someone", async () => {
    expect(
      await removeProjectMember(
        await accessAs(people.admin),
        people.stakeholder,
      ),
    ).toEqual({
      ok: true,
    });
  });

  it("refuses a project stakeholder", async () => {
    const result = await removeProjectMember(
      await accessAs(people.stakeholder),
      people.lead,
    );
    expect(result).toMatchObject({ ok: false });
    expect((await memberRow(people.lead)).removedAt).toBeNull();
  });

  it("won't remove the last active lead, even themselves", async () => {
    const result = await removeProjectMember(
      await accessAs(people.lead),
      people.lead,
    );
    expect(result).toMatchObject({
      ok: false,
      error: expect.stringContaining("at least one lead"),
    });
    expect((await memberRow(people.lead)).removedAt).toBeNull();
  });

  it("removes a lead when another lead remains", async () => {
    await addProjectMember(await accessAs(people.lead), people.colead, "lead");
    expect(
      await removeProjectMember(await accessAs(people.colead), people.lead),
    ).toEqual({
      ok: true,
    });
  });

  it("keeps one lead when two leads remove each other at once", async () => {
    await addProjectMember(await accessAs(people.lead), people.colead, "lead");
    const asLead = await accessAs(people.lead);
    const asColead = await accessAs(people.colead);
    const results = await Promise.all([
      removeProjectMember(asLead, people.colead),
      removeProjectMember(asColead, people.lead),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
  });

  it("says so for someone not on the project", async () => {
    const result = await removeProjectMember(
      await accessAs(people.lead),
      people.spare,
    );
    expect(result).toEqual({
      ok: false,
      error: "They're not on this project.",
    });
  });
});

describe("archiving", () => {
  it.each(["lead", "admin"] as const)(
    "lets a project lead or org admin (%s) archive and unarchive",
    async (who) => {
      expect(await archiveProject(await accessAs(people[who]))).toEqual({
        ok: true,
      });
      const [archived] = await db
        .select()
        .from(project)
        .where(eq(project.id, projectId));
      expect(archived.archivedAt).toBeInstanceOf(Date);

      expect(await unarchiveProject(await accessAs(people[who]))).toEqual({
        ok: true,
      });
      const [restored] = await db
        .select()
        .from(project)
        .where(eq(project.id, projectId));
      expect(restored.archivedAt).toBeNull();
    },
  );

  it("refuses a project stakeholder", async () => {
    expect(
      await archiveProject(await accessAs(people.stakeholder)),
    ).toMatchObject({ ok: false });
    await archiveProject(await accessAs(people.lead));
    expect(
      await unarchiveProject(await accessAs(people.stakeholder)),
    ).toMatchObject({ ok: false });
  });

  it("makes the project read-only but still viewable", async () => {
    await archiveProject(await accessAs(people.lead));

    const lead = await accessAs(people.lead);
    expect(lead.facts.projectArchived).toBe(true);
    expect(
      await addProjectMember(lead, people.spare, "stakeholder"),
    ).toMatchObject({ ok: false });
    expect(await removeProjectMember(lead, people.stakeholder)).toMatchObject({
      ok: false,
    });
    expect(await archiveProject(lead)).toMatchObject({ ok: false });
    await expect(
      accessAs(people.lead, "project:manage-members"),
    ).rejects.toMatchObject(notFound);
    await expect(
      accessAs(people.stakeholder, "response:submit"),
    ).rejects.toMatchObject(notFound);
    await expect(accessAs(people.stakeholder)).resolves.toBeTruthy();
  });

  it("hides archived projects from the list unless asked", async () => {
    await archiveProject(await accessAs(people.lead));
    signIn(people.lead);
    const access = await requireOrgAccess("/");

    expect((await listProjects(access)).map((p) => p.id)).not.toContain(
      projectId,
    );
    expect(
      await listProjects(access, { includeArchived: true }),
    ).toContainEqual(
      expect.objectContaining({ id: projectId, archived: true }),
    );
  });
});
