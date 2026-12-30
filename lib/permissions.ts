import type { OrgRole } from "@/lib/org-roles";

// Every permission check in the app goes through can(). It's a pure function:
// callers look up the facts (see lib/access.ts) and pass them in.

export const projectRoleNames = ["lead", "stakeholder"] as const;
export type ProjectRole = (typeof projectRoleNames)[number];

export const actions = [
  // Organization
  "org:manage-members", // members, their roles, and invitations
  "project:create",
  // A project
  "project:view", // the project, published updates, history, previous versions, trend chart
  "project:manage-members", // add or remove members, invite to the project
  "project:archive",
  "project:unarchive",
  "draft:view",
  "draft:write", // create and edit drafts
  "update:publish",
  "update:edit-published",
  "response:submit", // submit or edit your own response
  "response:view-missing", // see which stakeholders haven't responded
] as const;
export type Action = (typeof actions)[number];

export type Facts = {
  /** The user's role in the organization, or null if they aren't a member. */
  orgRole: OrgRole | null;
  /** Their role on the project from an active project_member row, if any. */
  projectRole: ProjectRole | null;
  /** Whether the project is archived. Every write on it is then denied. */
  projectArchived: boolean;
};

/** Facts for an organization-level action, where there's no project. */
export const orgFacts = (orgRole: OrgRole | null): Facts => ({
  orgRole,
  projectRole: null,
  projectArchived: false,
});

/** Only users whose org role is admin or lead can be made project leads. */
export function canBeProjectLead(orgRole: OrgRole | null): boolean {
  return orgRole === "admin" || orgRole === "lead";
}

export function can(facts: Facts, action: Action): boolean {
  const { orgRole, projectRole, projectArchived } = facts;
  // Someone outside the organization can do nothing in it, whatever their
  // project rows say.
  if (orgRole === null) {
    return false;
  }

  const isOrgAdmin = orgRole === "admin";
  // A lead row only counts for someone allowed to be a lead.
  const isLead = projectRole === "lead" && canBeProjectLead(orgRole);
  const isMember = projectRole !== null;
  const writable = !projectArchived;

  switch (action) {
    case "org:manage-members":
      return isOrgAdmin;
    case "project:create":
      return canBeProjectLead(orgRole);
    case "project:view":
      return isOrgAdmin || isMember;
    case "project:manage-members":
    case "project:archive":
      return writable && (isOrgAdmin || isLead);
    case "project:unarchive":
      return projectArchived && (isOrgAdmin || isLead);
    case "draft:view":
    case "response:view-missing":
      return isLead;
    case "draft:write":
    case "update:publish":
    case "update:edit-published":
      return writable && isLead;
    case "response:submit":
      return writable && projectRole === "stakeholder";
    default:
      return false;
  }
}
