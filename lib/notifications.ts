import { and, eq, isNull } from "drizzle-orm";

import { notification, projectMember } from "@/db/schema";
import type { ScopedQueries } from "@/db/scoped";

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
