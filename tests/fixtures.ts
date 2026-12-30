import { randomUUID } from "node:crypto";

import { eq, inArray } from "drizzle-orm";

import { db } from "@/db";
import {
  member,
  organization,
  project,
  projectMember,
  user,
} from "@/db/schema";
import type { OrgRole } from "@/lib/org-roles";
import type { ProjectRole } from "@/lib/permissions";

// Database rows for tests, inserted directly. Call cleanup() in afterAll;
// deleting the organizations removes their projects and memberships.
export function fixtures(prefix: string) {
  const tag = randomUUID().slice(0, 8);
  const orgIds: string[] = [];
  const userIds: string[] = [];

  return {
    async org(name = "Org") {
      const id = `${prefix}-org-${orgIds.length}-${tag}`;
      await db.insert(organization).values({ id, name, slug: id });
      orgIds.push(id);
      return id;
    },

    async person(name: string, memberships: [orgId: string, role: OrgRole][]) {
      const id = `${prefix}-user-${userIds.length}-${tag}`;
      await db.insert(user).values({ id, name, email: `${id}@example.com` });
      userIds.push(id);
      for (const [orgId, role] of memberships) {
        await db
          .insert(member)
          .values({ id: randomUUID(), orgId, userId: id, role });
      }
      return id;
    },

    async project(
      orgId: string,
      name: string,
      members: [userId: string, role: ProjectRole][],
      options: { archived?: boolean } = {},
    ) {
      const id = randomUUID();
      await db.insert(project).values({
        id,
        orgId,
        name,
        createdBy: members[0][0],
        archivedAt: options.archived ? new Date() : null,
      });
      for (const [userId, projectRole] of members) {
        await db
          .insert(projectMember)
          .values({ projectId: id, userId, orgId, projectRole });
      }
      return id;
    },

    async cleanup() {
      if (orgIds.length) {
        await db.delete(organization).where(inArray(organization.id, orgIds));
      }
      for (const id of userIds) {
        await db.delete(user).where(eq(user.id, id));
      }
    },
  };
}

/** What the mocked auth.api.getSession() returns for a signed-in user. */
export const sessionFor = (userId: string, activeOrganizationId: string) => ({
  user: { id: userId, name: "Tester", email: `${userId}@example.com` },
  session: { activeOrganizationId },
});
