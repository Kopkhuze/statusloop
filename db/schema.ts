// Database tables, defined with Drizzle. Run `npm run db:generate` after
// changing this file to create a migration.
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";

import { orgRoleNames } from "../lib/org-roles";
import { ratingNames } from "../lib/ratings";

// Better Auth's tables (https://www.better-auth.com/docs/concepts/database).
// Property names are the field names Better Auth uses; columns are snake_case.

const createdAt = () =>
  timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    activeOrganizationId: text("active_organization_id"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [index("session_user_id_idx").on(table.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", {
      withTimezone: true,
    }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", {
      withTimezone: true,
    }),
    scope: text("scope"),
    password: text("password"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index("account_user_id_idx").on(table.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)],
);

// Better Auth's organization plugin. An organization is a customer company.

// Only the app's own roles can be stored, never Better Auth's owner/member.
const roleIsValid = (column: string) =>
  sql.raw(
    `${column} in (${orgRoleNames.map((role) => `'${role}'`).join(", ")})`,
  );

export const organization = pgTable("organization", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  logo: text("logo"),
  metadata: text("metadata"),
  createdAt: createdAt(),
});

export const member = pgTable(
  "member",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    role: text("role").notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    unique("member_org_id_user_id_unique").on(table.orgId, table.userId),
    index("member_user_id_idx").on(table.userId),
    check("member_role_check", roleIsValid('"role"')),
  ],
);

export const invitation = pgTable(
  "invitation",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    role: text("role"),
    status: text("status").notNull().default("pending"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
    inviterId: text("inviter_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    // Extension: accepting also adds them to this project as a stakeholder.
    projectId: text("project_id").references(() => project.id, {
      onDelete: "cascade",
    }),
  },
  (table) => [
    index("invitation_org_id_idx").on(table.orgId),
    index("invitation_email_idx").on(table.email),
    check("invitation_role_check", roleIsValid('"role"')),
  ],
);

// Projects. Company-owned, so read and written through lib/tenant-db.ts.

export const project = pgTable(
  "project",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    orgId: text("org_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description"),
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (table) => [
    index("project_org_id_idx").on(table.orgId),
    // Lets project_member check that its org_id matches the project's.
    unique("project_id_org_id_unique").on(table.id, table.orgId),
  ],
);

export const projectMember = pgTable(
  "project_member",
  {
    projectId: text("project_id")
      .notNull()
      .references(() => project.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    orgId: text("org_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    projectRole: text("project_role").notNull(),
    addedAt: timestamp("added_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    // Set when someone is removed; their past responses are kept.
    removedAt: timestamp("removed_at", { withTimezone: true }),
  },
  (table) => [
    primaryKey({ columns: [table.projectId, table.userId] }),
    foreignKey({
      name: "project_member_project_org_fk",
      columns: [table.projectId, table.orgId],
      foreignColumns: [project.id, project.orgId],
    }).onDelete("cascade"),
    index("project_member_org_id_user_id_idx").on(table.orgId, table.userId),
    check(
      "project_member_project_role_check",
      sql`${sql.identifier("project_role")} in ('lead', 'stakeholder')`,
    ),
  ],
);

// Weekly updates, with the fixed three-section template. published_at is null
// while it's a draft.
export const projectUpdate = pgTable(
  "update",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    orgId: text("org_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    projectId: text("project_id").notNull(),
    authorId: text("author_id")
      .notNull()
      .references(() => user.id),
    doneThisWeek: text("done_this_week").notNull().default(""),
    nextWeek: text("next_week").notNull().default(""),
    risksBlockers: text("risks_blockers").notNull().default(""),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    editedAt: timestamp("edited_at", { withTimezone: true }),
    editedBy: text("edited_by").references(() => user.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("update_project_id_published_at_idx").on(
      table.projectId,
      table.publishedAt,
    ),
    // The update belongs to a project in the same organization.
    foreignKey({
      name: "update_project_org_fk",
      columns: [table.projectId, table.orgId],
      foreignColumns: [project.id, project.orgId],
    }).onDelete("cascade"),
  ],
);

// Earlier versions of a published update, saved each time it's edited.
// Revision 1 is the content as first published.
export const updateRevision = pgTable(
  "update_revision",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    orgId: text("org_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    updateId: text("update_id")
      .notNull()
      .references(() => projectUpdate.id, { onDelete: "cascade" }),
    revisionNumber: integer("revision_number").notNull(),
    doneThisWeek: text("done_this_week").notNull(),
    nextWeek: text("next_week").notNull(),
    risksBlockers: text("risks_blockers").notNull(),
    // Whose edit replaced this version.
    editedBy: text("edited_by")
      .notNull()
      .references(() => user.id),
    createdAt: createdAt(),
  },
  (table) => [
    unique("update_revision_update_id_revision_number_unique").on(
      table.updateId,
      table.revisionNumber,
    ),
  ],
);

// A stakeholder's rating of a published update, with an optional comment.
// One per stakeholder per update; responding again updates it.
export const response = pgTable(
  "response",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    orgId: text("org_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    updateId: text("update_id")
      .notNull()
      .references(() => projectUpdate.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    rating: text("rating").notNull(),
    comment: text("comment"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    unique("response_update_id_user_id_unique").on(
      table.updateId,
      table.userId,
    ),
    check(
      "response_rating_check",
      sql.raw(
        `"rating" in (${ratingNames.map((rating) => `'${rating}'`).join(", ")})`,
      ),
    ),
  ],
);

// In-app notifications (no email in v1). read_at is null while unread.
export const notification = pgTable(
  "notification",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    orgId: text("org_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    recipientId: text("recipient_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    actorId: text("actor_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    projectId: text("project_id")
      .notNull()
      .references(() => project.id, { onDelete: "cascade" }),
    updateId: text("update_id")
      .notNull()
      .references(() => projectUpdate.id, { onDelete: "cascade" }),
    responseId: text("response_id").references(() => response.id, {
      onDelete: "cascade",
    }),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (table) => [
    index("notification_recipient_id_read_at_idx").on(
      table.recipientId,
      table.readAt,
    ),
    check(
      "notification_type_check",
      sql`${sql.identifier("type")} in ('update_posted', 'response_received')`,
    ),
  ],
);
