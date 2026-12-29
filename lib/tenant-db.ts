import { and, eq, sql, type SQL } from "drizzle-orm";
import type {
  PgColumn,
  PgInsertValue,
  PgTable,
  PgUpdateSetSource,
} from "drizzle-orm/pg-core";
import { headers } from "next/headers";

import { db } from "@/db";
import { member } from "@/db/schema";
import { auth } from "@/lib/auth";

// All company data is read and written through this module, so every query
// is limited to one organization. See "Company data" in the README.

/** A company-owned table: it has an `orgId` property (column `org_id`). */
export type OrgTable = PgTable & { orgId: PgColumn };

// The shared connection, or a transaction on it.
type Executor = Omit<typeof db, "$client">;

type OrgInsertValue<T extends OrgTable> = Omit<T["$inferInsert"], "orgId"> & {
  orgId?: string;
};

// A select on one table: await it for the rows, or narrow it first.
export interface ScopedSelect<Row> extends PromiseLike<Row[]> {
  orderBy(...columns: (PgColumn | SQL)[]): ScopedSelect<Row>;
  limit(count: number): ScopedSelect<Row>;
  offset(count: number): ScopedSelect<Row>;
}

export class TenantScopeError extends Error {
  name = "TenantScopeError";
}

/**
 * Query functions limited to the active organization of the signed-in user.
 * Throws a TenantScopeError when there's no session, no active organization,
 * or the user is no longer a member of it.
 */
export async function tenantDb() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    throw new TenantScopeError("Not signed in.");
  }
  const orgId = session.session.activeOrganizationId;
  if (!orgId) {
    throw new TenantScopeError("No active organization.");
  }
  const [membership] = await db
    .select({ id: member.id })
    .from(member)
    .where(and(eq(member.orgId, orgId), eq(member.userId, session.user.id)))
    .limit(1);
  if (!membership) {
    throw new TenantScopeError("Not a member of the active organization.");
  }
  return forOrganization(orgId);
}

/**
 * Query functions limited to the given organization. For code that runs
 * outside a request, such as seed scripts; request code uses tenantDb().
 */
export function forOrganization(orgId: string) {
  if (!orgId) {
    throw new TenantScopeError("An organization ID is required.");
  }
  return {
    ...scopedQueries(orgId, db),

    /** Runs `work` in a transaction, with queries still scoped to this organization. */
    transaction<R>(work: (tx: ScopedQueries) => Promise<R>) {
      return db.transaction((tx) => work(scopedQueries(orgId, tx)));
    },
  };
}

export type ScopedQueries = ReturnType<typeof scopedQueries>;

function scopedQueries(orgId: string, executor: Executor) {
  const scoped = (table: OrgTable, where?: SQL) =>
    and(eq(table.orgId, orgId), where);

  const checkOrgId = (value: unknown) => {
    if (value !== undefined && value !== orgId) {
      throw new TenantScopeError(
        "Can't write a row that belongs to another organization.",
      );
    }
  };

  return {
    orgId,

    /** Rows of `table` in this organization that also match `where`. */
    select<T extends OrgTable>(
      table: T,
      where?: SQL,
    ): ScopedSelect<T["$inferSelect"]> {
      // Drizzle can't infer the row type for a generic table, so name it here.
      return executor
        .select()
        .from(table as PgTable)
        .where(scoped(table, where)) as unknown as ScopedSelect<
        T["$inferSelect"]
      >;
    },

    /** Inserts rows into this organization; `orgId` is filled in. */
    insert<T extends OrgTable>(
      table: T,
      values: OrgInsertValue<T> | OrgInsertValue<T>[],
    ) {
      const rows = (Array.isArray(values) ? values : [values]).map((row) => {
        checkOrgId(row.orgId);
        return { ...row, orgId } as PgInsertValue<T>;
      });
      return executor.insert(table).values(rows);
    },

    /** Updates rows of `table` in this organization that match `where`. */
    update<T extends OrgTable>(
      table: T,
      set: PgUpdateSetSource<T>,
      where?: SQL,
    ) {
      checkOrgId((set as { orgId?: unknown }).orgId);
      return executor.update(table).set(set).where(scoped(table, where));
    },

    /** Deletes rows of `table` in this organization that match `where`. */
    delete<T extends OrgTable>(table: T, where?: SQL) {
      return executor.delete(table).where(scoped(table, where));
    },

    /**
     * Inside a transaction, waits for and holds a lock on this organization
     * until the transaction ends, so checks like "keep at least one admin"
     * can't race each other.
     */
    async lockOrganization() {
      await executor.execute(
        sql`select pg_advisory_xact_lock(hashtext(${orgId}))`,
      );
    },
  };
}
