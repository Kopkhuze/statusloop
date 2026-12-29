import { createAccessControl } from "better-auth/plugins/access";
import { defaultStatements } from "better-auth/plugins/organization/access";

// The organization-level roles. They replace Better Auth's default
// owner/admin/member. What someone can do on a particular project comes from
// their project role instead (#14).
export const orgRoleNames = ["admin", "lead", "stakeholder"] as const;
export type OrgRole = (typeof orgRoleNames)[number];

const statement = {
  organization: defaultStatements.organization,
  member: defaultStatements.member,
  invitation: defaultStatements.invitation,
  project: ["create"],
} as const;

export const ac = createAccessControl(statement);

export const orgRoles = {
  // Manages the organization's users and roles, and creates projects.
  admin: ac.newRole({
    organization: ["update"],
    member: ["create", "update", "delete"],
    invitation: ["create", "cancel"],
    project: ["create"],
  }),
  // Creates projects and runs them.
  lead: ac.newRole({ project: ["create"] }),
  // Reads updates and responds.
  stakeholder: ac.newRole({}),
} satisfies Record<OrgRole, unknown>;
