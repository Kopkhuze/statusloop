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
import { member, notification, projectMember } from "@/db/schema";
import { forOrganization } from "@/db/scoped";
import { requireOrgAccess, requireProjectPermission } from "@/lib/access";
import {
  countUnread,
  countUnreadElsewhere,
  listNotifications,
  markAllRead,
  markRead,
  notifyUpdatePosted,
} from "@/lib/notifications";
import { respond } from "@/lib/responses";
import {
  createDraft,
  editPublished,
  publishUpdate,
  saveDraft,
} from "@/lib/updates";

import { fixtures, sessionFor } from "./fixtures";

const { getSession } = vi.hoisted(() => ({ getSession: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

const f = fixtures("notif");
let orgId: string;
let people: Record<
  | "admin"
  | "lead"
  | "colead"
  | "exLead"
  | "stakeholder"
  | "other"
  | "exStakeholder",
  string
>;
let projectId: string;

const accessAs = async (userId: string) => {
  getSession.mockResolvedValue(sessionFor(userId, orgId));
  return requireProjectPermission(projectId, "project:view", "/");
};

const sections = { doneThisWeek: "Done", nextWeek: "Next", risksBlockers: "" };

const allNotifications = () =>
  db.select().from(notification).where(eq(notification.projectId, projectId));

const recipients = async (type?: string) =>
  (await allNotifications())
    .filter((n) => !type || n.type === type)
    .map((n) => n.recipientId)
    .sort();

async function published() {
  const result = await publishUpdate(
    await accessAs(people.lead),
    null,
    sections,
  );
  if (!result.ok) throw new Error(result.error);
  return result.updateId;
}

beforeAll(async () => {
  orgId = await f.org("Acme");
  people = {
    admin: await f.person("Ada Admin", [[orgId, "admin"]]),
    lead: await f.person("Lee Lead", [[orgId, "lead"]]),
    colead: await f.person("Col Colead", [[orgId, "lead"]]),
    exLead: await f.person("Exa Exlead", [[orgId, "lead"]]),
    stakeholder: await f.person("Sid Stakeholder", [[orgId, "stakeholder"]]),
    other: await f.person("Oli Other", [[orgId, "stakeholder"]]),
    exStakeholder: await f.person("Exo Exstake", [[orgId, "stakeholder"]]),
  };
});

beforeEach(async () => {
  projectId = await f.project(orgId, "Apollo", [
    [people.lead, "lead"],
    [people.colead, "lead"],
    [people.exLead, "lead"],
    [people.stakeholder, "stakeholder"],
    [people.other, "stakeholder"],
    [people.exStakeholder, "stakeholder"],
  ]);
  for (const id of [people.exLead, people.exStakeholder]) {
    await db
      .update(projectMember)
      .set({ removedAt: new Date() })
      .where(
        and(
          eq(projectMember.projectId, projectId),
          eq(projectMember.userId, id),
        ),
      );
  }
});

afterAll(async () => {
  await f.cleanup();
  await client.end();
});

const sorted = (...ids: string[]) => [...ids].sort();

describe("publishing", () => {
  it("notifies every active stakeholder and nobody else", async () => {
    const updateId = await published();
    expect(await recipients()).toEqual(
      sorted(people.stakeholder, people.other),
    );
    expect(await allNotifications()).toContainEqual(
      expect.objectContaining({
        orgId,
        type: "update_posted",
        actorId: people.lead,
        projectId,
        updateId,
        responseId: null,
        readAt: null,
      }),
    );
  });

  it("notifies when a draft is published, but not when it's saved", async () => {
    const access = await accessAs(people.lead);
    const draft = await createDraft(access, sections);
    if (!draft.ok) throw new Error(draft.error);
    await saveDraft(access, draft.updateId, { ...sections, nextWeek: "Later" });
    expect(await allNotifications()).toEqual([]);

    await publishUpdate(access, draft.updateId, sections);
    expect(await recipients()).toEqual(
      sorted(people.stakeholder, people.other),
    );
  });

  it("doesn't notify anyone when a published update is edited", async () => {
    const updateId = await published();
    const before = (await allNotifications()).length;
    await editPublished(await accessAs(people.colead), updateId, {
      ...sections,
      nextWeek: "Changed",
    });
    expect(await allNotifications()).toHaveLength(before);
  });
});

describe("responding", () => {
  it("notifies every active lead of a new response", async () => {
    const updateId = await published();
    await respond(await accessAs(people.stakeholder), updateId, {
      rating: "at_risk",
    });

    const received = (await allNotifications()).filter(
      (n) => n.type === "response_received",
    );
    expect(received.map((n) => n.recipientId).sort()).toEqual(
      sorted(people.lead, people.colead),
    );
    expect(received[0]).toMatchObject({
      actorId: people.stakeholder,
      updateId,
      responseId: expect.any(String),
    });
  });

  it("doesn't notify anyone when a response is edited", async () => {
    const updateId = await published();
    const access = await accessAs(people.stakeholder);
    await respond(access, updateId, { rating: "at_risk" });
    await respond(access, updateId, {
      rating: "on_track",
      comment: "Better now",
    });
    expect(await recipients("response_received")).toEqual(
      sorted(people.lead, people.colead),
    );
  });
});

describe("who isn't notified", () => {
  it("leaves out removed members", async () => {
    const updateId = await published();
    await respond(await accessAs(people.other), updateId, {
      rating: "on_track",
    });
    const all = await recipients();
    expect(all).not.toContain(people.exLead);
    expect(all).not.toContain(people.exStakeholder);
  });

  it("leaves out an org admin who isn't on the project", async () => {
    const updateId = await published();
    await respond(await accessAs(people.other), updateId, {
      rating: "on_track",
    });
    expect(await recipients()).not.toContain(people.admin);
  });

  it("leaves out the person who caused it", async () => {
    const updateId = await published();
    await db.delete(notification).where(eq(notification.projectId, projectId));
    // As if a stakeholder had caused the notification about the update.
    await forOrganization(orgId).transaction((tx) =>
      notifyUpdatePosted(tx, {
        actorId: people.stakeholder,
        projectId,
        updateId,
      }),
    );
    expect(await recipients()).toEqual([people.other]);
  });
});

describe("reading notifications", () => {
  let otherOrgId: string;
  let otherProjectId: string;

  beforeAll(async () => {
    // Sid is also a stakeholder in a second organization.
    otherOrgId = await f.org("Globex");
    const otherLead = await f.person("Gia Globexlead", [[otherOrgId, "lead"]]);
    await db.insert(member).values({
      id: crypto.randomUUID(),
      orgId: otherOrgId,
      userId: people.stakeholder,
      role: "stakeholder",
    });
    otherProjectId = await f.project(otherOrgId, "Gamma", [
      [otherLead, "lead"],
      [people.stakeholder, "stakeholder"],
    ]);
    getSession.mockResolvedValue(sessionFor(otherLead, otherOrgId));
    const access = await requireProjectPermission(
      otherProjectId,
      "project:view",
      "/",
    );
    await publishUpdate(access, null, sections);
  });

  // Start each test without the notifications earlier tests left in Acme.
  beforeEach(async () => {
    await db.delete(notification).where(eq(notification.orgId, orgId));
  });

  const orgAccessAs = async (userId: string, org = orgId) => {
    getSession.mockResolvedValue(sessionFor(userId, org));
    return requireOrgAccess("/");
  };

  it("counts only the current user's unread notifications in the active organization", async () => {
    await published();
    await published();
    expect(await countUnread(await orgAccessAs(people.stakeholder))).toBe(2);
    expect(
      await countUnread(await orgAccessAs(people.stakeholder, otherOrgId)),
    ).toBe(1);
    expect(await countUnread(await orgAccessAs(people.admin))).toBe(0);
  });

  it("lists who did what on which project, newest first, linking to the update", async () => {
    const first = await published();
    await respond(await accessAs(people.stakeholder), first, {
      rating: "on_track",
    });
    const second = await published();

    const items = await listNotifications(
      await orgAccessAs(people.stakeholder),
    );
    expect(
      items
        .slice(0, 2)
        .map((n) => [n.type, n.actorName, n.projectName, n.href]),
    ).toEqual([
      [
        "update_posted",
        "Lee Lead",
        "Apollo",
        `/projects/${projectId}/updates/${second}`,
      ],
      [
        "update_posted",
        "Lee Lead",
        "Apollo",
        `/projects/${projectId}/updates/${first}`,
      ],
    ]);
    const leadItems = await listNotifications(await orgAccessAs(people.lead));
    expect(leadItems[0]).toMatchObject({
      type: "response_received",
      actorName: "Sid Stakeholder",
      read: false,
    });
  });

  it("marks one read, and only the user's own", async () => {
    await published();
    const access = await orgAccessAs(people.stakeholder);
    const [item] = await listNotifications(access);
    const before = await countUnread(access);

    expect(await markRead(await orgAccessAs(people.other), item.id)).toBeNull();
    expect(await countUnread(await orgAccessAs(people.stakeholder))).toBe(
      before,
    );

    expect(await markRead(await orgAccessAs(people.stakeholder), item.id)).toBe(
      item.href,
    );
    expect(await countUnread(await orgAccessAs(people.stakeholder))).toBe(
      before - 1,
    );
  });

  it("counts unread in each other organization, not the active one", async () => {
    await published();
    expect(
      await countUnreadElsewhere(await orgAccessAs(people.stakeholder)),
    ).toEqual({ [otherOrgId]: 1 });
    expect(
      await countUnreadElsewhere(
        await orgAccessAs(people.stakeholder, otherOrgId),
      ),
    ).toEqual({ [orgId]: 1 });
    // Someone in one organization has no others.
    expect(await countUnreadElsewhere(await orgAccessAs(people.other))).toEqual(
      {},
    );
  });

  it("marks all read in the active organization only", async () => {
    await published();
    await markAllRead(await orgAccessAs(people.stakeholder));
    expect(await countUnread(await orgAccessAs(people.stakeholder))).toBe(0);
    expect(
      await countUnread(await orgAccessAs(people.stakeholder, otherOrgId)),
    ).toBe(1);
    expect(await countUnread(await orgAccessAs(people.other))).toBeGreaterThan(
      0,
    );
  });
});
