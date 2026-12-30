import { and, desc, eq, inArray, isNull } from "drizzle-orm";

import { db } from "@/db";
import { notification, project, projectMember, user } from "@/db/schema";
import { forOrganization, type ScopedQueries } from "@/db/scoped";
import type { OrgAccess } from "@/lib/access";
import { listMemberships } from "@/lib/memberships";

// In-app notifications. They're created inside the transaction of whatever
// caused them, so they exist exactly when that change does.

export const notificationTypes = [
  "update_posted",
  "response_received",
] as const;
export type NotificationType = (typeof notificationTypes)[number];

async function activeMembers(
  tx: ScopedQueries,
  projectId: string,
  projectRole: "lead" | "stakeholder",
): Promise<string[]> {
  const rows = await tx.select(
    projectMember,
    and(
      eq(projectMember.projectId, projectId),
      eq(projectMember.projectRole, projectRole),
      isNull(projectMember.removedAt),
    ),
  );
  return rows.map((row) => row.userId);
}

async function notify(
  tx: ScopedQueries,
  recipients: string[],
  details: {
    type: NotificationType;
    actorId: string;
    projectId: string;
    updateId: string;
    responseId?: string;
  },
) {
  // Nobody is notified about their own action.
  const others = recipients.filter((id) => id !== details.actorId);
  if (others.length === 0) {
    return;
  }
  await tx.insert(
    notification,
    others.map((recipientId) => ({
      recipientId,
      type: details.type,
      actorId: details.actorId,
      projectId: details.projectId,
      updateId: details.updateId,
      responseId: details.responseId ?? null,
    })),
  );
}

/** A newly published update notifies the project's active stakeholders. */
export async function notifyUpdatePosted(
  tx: ScopedQueries,
  details: { actorId: string; projectId: string; updateId: string },
) {
  await notify(tx, await activeMembers(tx, details.projectId, "stakeholder"), {
    type: "update_posted",
    ...details,
  });
}

/** A new response notifies the project's active leads. */
export async function notifyResponseReceived(
  tx: ScopedQueries,
  details: {
    actorId: string;
    projectId: string;
    updateId: string;
    responseId: string;
  },
) {
  await notify(tx, await activeMembers(tx, details.projectId, "lead"), {
    type: "response_received",
    ...details,
  });
}

export type NotificationItem = {
  id: string;
  type: NotificationType;
  actorName: string;
  projectName: string;
  href: string;
  createdAt: Date;
  read: boolean;
};

const mine = (access: OrgAccess) =>
  eq(notification.recipientId, access.user.id);

/** How many unread notifications the user has in the active organization. */
export async function countUnread(access: OrgAccess): Promise<number> {
  return access.db.count(
    notification,
    and(mine(access), isNull(notification.readAt)),
  );
}

/** The user's most recent notifications in the active organization. */
export async function listNotifications(
  access: OrgAccess,
  limit = 20,
): Promise<NotificationItem[]> {
  const rows = await access.db
    .select(notification, mine(access))
    .orderBy(desc(notification.createdAt))
    .limit(limit);
  if (rows.length === 0) {
    return [];
  }
  const [actors, projects] = await Promise.all([
    // Names of the people who caused them.
    db
      .select({ id: user.id, name: user.name })
      .from(user)
      .where(
        inArray(
          user.id,
          rows.map((row) => row.actorId),
        ),
      ),
    access.db.select(
      project,
      inArray(
        project.id,
        rows.map((row) => row.projectId),
      ),
    ),
  ]);
  const actorNames = new Map(actors.map((a) => [a.id, a.name]));
  const projectNames = new Map(projects.map((p) => [p.id, p.name]));
  return rows.map((row) => ({
    id: row.id,
    type: row.type as NotificationType,
    actorName: actorNames.get(row.actorId) ?? "Someone",
    projectName: projectNames.get(row.projectId) ?? "a project",
    href: `/projects/${row.projectId}/updates/${row.updateId}`,
    createdAt: row.createdAt,
    read: row.readAt !== null,
  }));
}

/** Marks one of the user's notifications read; returns where it points. */
export async function markRead(
  access: OrgAccess,
  notificationId: string,
): Promise<string | null> {
  const [row] = await access.db
    .update(
      notification,
      { readAt: new Date() },
      and(mine(access), eq(notification.id, notificationId)),
    )
    .returning({
      projectId: notification.projectId,
      updateId: notification.updateId,
    });
  return row ? `/projects/${row.projectId}/updates/${row.updateId}` : null;
}

/** Marks all of the user's notifications in the active organization read. */
export async function markAllRead(access: OrgAccess): Promise<void> {
  await access.db.update(
    notification,
    { readAt: new Date() },
    and(mine(access), isNull(notification.readAt)),
  );
}

/**
 * The user's unread notification count in each of their other organizations
 * (not the active one), keyed by organization ID. Each count is scoped to
 * its own organization.
 */
export async function countUnreadElsewhere(
  access: OrgAccess,
): Promise<Record<string, number>> {
  const memberships = await listMemberships(access.user.id);
  const others = memberships.filter(
    (m) => m.organizationId !== access.organizationId,
  );
  const counts = await Promise.all(
    others.map((m) =>
      forOrganization(m.organizationId).count(
        notification,
        and(
          eq(notification.recipientId, access.user.id),
          isNull(notification.readAt),
        ),
      ),
    ),
  );
  return Object.fromEntries(
    others.map((m, i) => [m.organizationId, counts[i]]),
  );
}
