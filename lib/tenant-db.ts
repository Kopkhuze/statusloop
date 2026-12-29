import { and, eq, type SQL } from "drizzle-orm";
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

type OrgInsertValue<T extends OrgTable> = Omit<PgInsertValue<T>, "orgId"> & {
  orgId?: string;
};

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
    select<T extends OrgTable>(table: T, where?: SQL) {
      return db
        .select()
        .from(table as PgTable)
        .where(scoped(table, where));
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
      return db.insert(table).values(rows);
    },

    /** Updates rows of `table` in this organization that match `where`. */
    update<T extends OrgTable>(
      table: T,
      set: PgUpdateSetSource<T>,
      where?: SQL,
    ) {
      checkOrgId((set as { orgId?: unknown }).orgId);
      return db.update(table).set(set).where(scoped(table, where));
    },

    /** Deletes rows of `table` in this organization that match `where`. */
    delete<T extends OrgTable>(table: T, where?: SQL) {
      return db.delete(table).where(scoped(table, where));
    },
  };
}
