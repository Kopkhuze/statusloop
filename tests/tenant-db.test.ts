import { randomUUID } from "node:crypto";

import { eq, sql } from "drizzle-orm";
import { pgTable, serial, text } from "drizzle-orm/pg-core";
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
import { member, organization, user } from "@/db/schema";
import { forOrganization, TenantScopeError, tenantDb } from "@/lib/tenant-db";

const { getSession } = vi.hoisted(() => ({ getSession: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

// A company-owned table that only exists for these tests.
const tableName = `tenant_test_${randomUUID().slice(0, 8)}`;
const rows = pgTable(tableName, {
  id: serial("id").primaryKey(),
  orgId: text("org_id").notNull(),
  label: text("label").notNull(),
});

const orgA = `org-a-${randomUUID()}`;
const orgB = `org-b-${randomUUID()}`;

const labelsIn = async (orgId: string) =>
  (await db.select().from(rows).where(eq(rows.orgId, orgId)))
    .map((row) => row.label)
    .sort();

beforeAll(async () => {
  await db.execute(
    sql.raw(
      `create table "${tableName}" (id serial primary key, org_id text not null, label text not null)`,
    ),
  );
});

beforeEach(async () => {
  await db.delete(rows);
  await db.insert(rows).values([
    { orgId: orgA, label: "a1" },
    { orgId: orgA, label: "a2" },
    { orgId: orgB, label: "b1" },
  ]);
});

afterAll(async () => {
  await db.execute(sql.raw(`drop table if exists "${tableName}"`));
  await client.end();
});

describe("forOrganization", () => {
  const a = () => forOrganization(orgA);

  it("reads only the organization's rows", async () => {
    const result = await a().select(rows);
    expect(result.map((row) => row.label).sort()).toEqual(["a1", "a2"]);
  });

  it("can't read another organization's row, even by asking for it", async () => {
    const result = await a().select(rows, eq(rows.label, "b1"));
    expect(result).toEqual([]);
  });

  it("can't update another organization's rows", async () => {
    await a().update(rows, { label: "changed" }, eq(rows.label, "b1"));
    expect(await labelsIn(orgB)).toEqual(["b1"]);

    await a().update(rows, { label: "changed" });
    expect(await labelsIn(orgA)).toEqual(["changed", "changed"]);
    expect(await labelsIn(orgB)).toEqual(["b1"]);
  });

  it("can't move a row into another organization", async () => {
    expect(() => a().update(rows, { orgId: orgB })).toThrow(TenantScopeError);
    expect(await labelsIn(orgB)).toEqual(["b1"]);
  });

  it("can't delete another organization's rows", async () => {
    await a().delete(rows, eq(rows.label, "b1"));
    expect(await labelsIn(orgB)).toEqual(["b1"]);

    await a().delete(rows);
    expect(await labelsIn(orgA)).toEqual([]);
    expect(await labelsIn(orgB)).toEqual(["b1"]);
  });

  it("sets the organization on inserted rows", async () => {
    await a().insert(rows, [{ label: "a3" }, { label: "a4", orgId: orgA }]);
    expect(await labelsIn(orgA)).toEqual(["a1", "a2", "a3", "a4"]);
  });

  it("refuses to insert rows into another organization", async () => {
    expect(() =>
      a().insert(rows, [{ label: "ok" }, { label: "sneaky", orgId: orgB }]),
    ).toThrow(TenantScopeError);
    expect(await labelsIn(orgA)).toEqual(["a1", "a2"]);
    expect(await labelsIn(orgB)).toEqual(["b1"]);
  });

  it("keeps queries scoped inside a transaction", async () => {
    const seen = await a().transaction(async (tx) => {
      await tx.insert(rows, { label: "a3" });
      expect(() => tx.insert(rows, { label: "x", orgId: orgB })).toThrow(
        TenantScopeError,
      );
      return (await tx.select(rows)).map((row) => row.label).sort();
    });
    expect(seen).toEqual(["a1", "a2", "a3"]);
  });

  it("rolls the whole transaction back when it fails", async () => {
    await expect(
      a().transaction(async (tx) => {
        await tx.insert(rows, { label: "a3" });
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
    expect(await labelsIn(orgA)).toEqual(["a1", "a2"]);
  });

  it("needs an organization ID", () => {
    expect(() => forOrganization("")).toThrow(TenantScopeError);
  });
});

describe("tenantDb", () => {
  const userId = `tenant-user-${randomUUID()}`;

  beforeAll(async () => {
    await db.insert(user).values({
      id: userId,
      name: "Tenant Tester",
      email: `${userId}@example.com`,
    });
    await db.insert(organization).values([
      { id: orgA, name: "A", slug: orgA },
      { id: orgB, name: "B", slug: orgB },
    ]);
    await db
      .insert(member)
      .values({ id: randomUUID(), orgId: orgA, userId, role: "admin" });
  });

  afterAll(async () => {
    await db.delete(organization).where(eq(organization.id, orgA));
    await db.delete(organization).where(eq(organization.id, orgB));
    await db.delete(user).where(eq(user.id, userId));
  });

  beforeEach(() => getSession.mockReset());

  const signedIn = (activeOrganizationId: string | null) =>
    getSession.mockResolvedValue({
      user: { id: userId },
      session: { activeOrganizationId },
    });

  it("is limited to the session's active organization", async () => {
    signedIn(orgA);
    const scoped = await tenantDb();
    expect(scoped.orgId).toBe(orgA);
    const result = await scoped.select(rows);
    expect(result.map((row) => row.label).sort()).toEqual(["a1", "a2"]);
  });

  it("fails without a session", async () => {
    getSession.mockResolvedValue(null);
    await expect(tenantDb()).rejects.toThrow(TenantScopeError);
  });

  it("fails without an active organization", async () => {
    signedIn(null);
    await expect(tenantDb()).rejects.toThrow(TenantScopeError);
  });

  it("fails when the user isn't a member of the active organization", async () => {
    signedIn(orgB);
    await expect(tenantDb()).rejects.toThrow(
      "Not a member of the active organization.",
    );
  });
});
