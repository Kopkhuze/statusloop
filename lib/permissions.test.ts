import { describe, expect, it } from "vitest";

import { orgRoleNames, type OrgRole } from "./org-roles";
import {
  actions,
  can,
  canBeProjectLead,
  orgFacts,
  projectRoleNames,
  type Action,
  type Facts,
  type ProjectRole,
} from "./permissions";

// Who may do what, written out independently of the implementation. Each
// entry is "orgRole/projectRole/state", where "none" means no role, the state
// is "open" or "archived", and "*" matches anything. Every combination not
// listed must be denied.
const allowed: Record<Action, string[]> = {
  "org:manage-members": ["admin/*/*"],
  "project:create": ["admin/*/*", "lead/*/*"],
  "project:view": [
    "admin/*/*",
    "lead/lead/*",
    "lead/stakeholder/*",
    // Inconsistent data (a stakeholder can't be made a lead), but they are
    // still on the project.
    "stakeholder/lead/*",
    "stakeholder/stakeholder/*",
  ],
  "project:manage-members": ["admin/*/open", "lead/lead/open"],
  "project:archive": ["admin/*/open", "lead/lead/open"],
  "project:unarchive": ["admin/*/archived", "lead/lead/archived"],
  "draft:view": ["admin/lead/*", "lead/lead/*"],
  "draft:write": ["admin/lead/open", "lead/lead/open"],
  "update:publish": ["admin/lead/open", "lead/lead/open"],
  "update:edit-published": ["admin/lead/open", "lead/lead/open"],
  "response:submit": [
    "admin/stakeholder/open",
    "lead/stakeholder/open",
    "stakeholder/stakeholder/open",
  ],
  "response:view-missing": ["admin/lead/*", "lead/lead/*"],
};

const orgRoles: (OrgRole | null)[] = [...orgRoleNames, null];
const projectRoles: (ProjectRole | null)[] = [...projectRoleNames, null];

const label = (facts: Facts) =>
  [
    facts.orgRole ?? "none",
    facts.projectRole ?? "none",
    facts.projectArchived ? "archived" : "open",
  ].join("/");

const matches = (pattern: string, facts: Facts) => {
  const want = pattern.split("/");
  return label(facts)
    .split("/")
    .every((part, i) => want[i] === "*" || want[i] === part);
};

const cases = actions.flatMap((action) =>
  orgRoles.flatMap((orgRole) =>
    projectRoles.flatMap((projectRole) =>
      [false, true].map((projectArchived) => {
        const facts = { orgRole, projectRole, projectArchived };
        return {
          action,
          facts,
          name: `${action} for ${label(facts)}`,
          expected: allowed[action].some((pattern) => matches(pattern, facts)),
        };
      }),
    ),
  ),
);

describe("can", () => {
  it("covers every combination of org role, project role, state and action", () => {
    expect(cases).toHaveLength(actions.length * 4 * 3 * 2);
  });

  it.each(cases)("$name: $expected", ({ facts, action, expected }) => {
    expect(can(facts, action)).toBe(expected);
  });

  it("denies anything it doesn't know", () => {
    const admin = {
      orgRole: "admin",
      projectRole: "lead",
      projectArchived: false,
    } as const;
    expect(can(admin, "billing:manage" as Action)).toBe(false);
  });

  it("lets one person lead one project and be a stakeholder on another", () => {
    const onA = {
      orgRole: "lead",
      projectRole: "lead",
      projectArchived: false,
    } as const;
    const onB = { ...onA, projectRole: "stakeholder" } as const;
    expect(can(onA, "update:publish")).toBe(true);
    expect(can(onA, "response:submit")).toBe(false);
    expect(can(onB, "update:publish")).toBe(false);
    expect(can(onB, "response:submit")).toBe(true);
  });
});

describe("orgFacts", () => {
  it("describes an organization-level check with no project", () => {
    expect(orgFacts("lead")).toEqual({
      orgRole: "lead",
      projectRole: null,
      projectArchived: false,
    });
  });
});

describe("canBeProjectLead", () => {
  it("allows only org admins and leads", () => {
    expect(orgRoles.filter(canBeProjectLead)).toEqual(["admin", "lead"]);
  });
});
