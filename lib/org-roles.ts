import { createAccessControl } from "better-auth/plugins/access";
import { defaultStatements } from "better-auth/plugins/organization/access";

// The organization-level roles. They replace Better Auth's default
// owner/admin/member. The app's own permission rules live in lib/permissions.ts;
// the settings below are what Better Auth needs for its member and invitation
// endpoints, and match those rules.
export const orgRoleNames = ["admin", "lead", "stakeholder"] as const;
export type OrgRole = (typeof orgRoleNames)[number];

const statement = {
  organization: defaultStatements.organization,
  member: defaultStatements.member,
  invitation: defaultStatements.invitation,
} as const;

export const ac = createAccessControl(statement);

export const orgRoles = {
  // Manages the organization's users, roles and invitations.
  admin: ac.newRole({
    organization: ["update"],
    member: ["create", "update", "delete"],
    invitation: ["create", "cancel"],
  }),
  lead: ac.newRole({}),
  stakeholder: ac.newRole({}),
} satisfies Record<OrgRole, unknown>;
