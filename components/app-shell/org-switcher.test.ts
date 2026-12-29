import { createElement, isValidElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Membership } from "@/lib/memberships";

import { CurrentOrgSwitcher } from "./current-org-switcher";
import { OrgSwitcher } from "./org-switcher";

const { getSession, listMemberships } = vi.hoisted(() => ({
  getSession: vi.fn(),
  listMemberships: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("@/lib/memberships", () => ({ listMemberships }));
vi.mock("@/app/organizations/actions", () => ({
  switchOrganizationAction: vi.fn(),
}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));

const acme: Membership = {
  organizationId: "org-acme",
  name: "Acme",
  slug: "acme",
  role: "admin",
};
const globex: Membership = {
  organizationId: "org-globex",
  name: "Globex",
  slug: "globex",
  role: "stakeholder",
};

describe("CurrentOrgSwitcher", () => {
  beforeEach(() => {
    getSession.mockResolvedValue({
      user: { id: "u1" },
      session: { activeOrganizationId: "org-acme" },
    });
  });

  it("is hidden for a user in one organization", async () => {
    listMemberships.mockResolvedValue([acme]);
    expect(await CurrentOrgSwitcher()).toBeNull();
  });

  it("is hidden for a logged-out visitor", async () => {
    getSession.mockResolvedValue(null);
    expect(await CurrentOrgSwitcher()).toBeNull();
  });

  it("shows every organization for a user in several", async () => {
    listMemberships.mockResolvedValue([acme, globex]);
    const element = await CurrentOrgSwitcher();
    expect(isValidElement(element)).toBe(true);
    expect(element?.props).toEqual({
      memberships: [acme, globex],
      activeOrganizationId: "org-acme",
    });
  });
});

describe("OrgSwitcher", () => {
  it("names the active organization on a 44px-tall button", () => {
    const html = renderToStaticMarkup(
      createElement(OrgSwitcher, {
        memberships: [acme, globex],
        activeOrganizationId: "org-globex",
      }),
    );
    expect(html).toMatch(/<button[^>]*class="[^"]*\bh-11\b/);
    expect(html).toContain(">Globex</span>");
  });
});
