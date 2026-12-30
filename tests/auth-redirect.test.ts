import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { proxy } from "@/proxy";

const getSession = vi.fn();
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

const request = (path: string, cookie?: string) =>
  new NextRequest(new URL(path, "http://localhost:3000"), {
    headers: cookie ? { cookie } : {},
  });

describe("proxy", () => {
  it("redirects a visitor with no session to login, remembering the page", () => {
    const response = proxy(request("/projects/1?tab=updates"));
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "http://localhost:3000/login?next=%2Fprojects%2F1%3Ftab%3Dupdates",
    );
  });

  it("lets the login, sign-up and invitation pages through", () => {
    for (const path of ["/login", "/sign-up", "/invite/abc123"]) {
      expect(proxy(request(path)).headers.get("location")).toBeNull();
    }
  });

  it("lets a visitor with a session cookie through", () => {
    const response = proxy(request("/", "better-auth.session_token=abc"));
    expect(response.headers.get("location")).toBeNull();
  });
});

describe("requireUser", () => {
  beforeEach(() => getSession.mockReset());

  it("redirects to login on the server when there's no session", async () => {
    getSession.mockResolvedValue(null);
    const { requireUser } = await import("@/lib/session");
    await expect(requireUser("/projects/1")).rejects.toMatchObject({
      digest: expect.stringContaining("/login?next=%2Fprojects%2F1"),
    });
  });

  it("returns the signed-in user", async () => {
    getSession.mockResolvedValue({
      user: { id: "u1", name: "Ada", email: "ada@example.com", image: null },
    });
    const { requireUser } = await import("@/lib/session");
    await expect(requireUser("/")).resolves.toEqual({
      id: "u1",
      name: "Ada",
      email: "ada@example.com",
    });
  });
});

describe("requireActiveOrganization", () => {
  beforeEach(() => getSession.mockReset());

  const signedIn = (activeOrganizationId: string | null) => ({
    user: { id: "u1", name: "Ada", email: "ada@example.com" },
    session: { activeOrganizationId },
  });

  it("redirects to login when there's no session", async () => {
    getSession.mockResolvedValue(null);
    const { requireActiveOrganization } = await import("@/lib/session");
    await expect(requireActiveOrganization("/projects")).rejects.toMatchObject({
      digest: expect.stringContaining("/login?next=%2Fprojects"),
    });
  });

  it("sends a user with no active organization on to pick or create one", async () => {
    getSession.mockResolvedValue(signedIn(null));
    const { requireActiveOrganization } = await import("@/lib/session");
    await expect(requireActiveOrganization("/projects")).rejects.toMatchObject({
      digest: expect.stringContaining("/onboarding/continue?next=%2Fprojects"),
    });
  });

  it("returns the user and their active organization", async () => {
    getSession.mockResolvedValue(signedIn("org1"));
    const { requireActiveOrganization } = await import("@/lib/session");
    await expect(requireActiveOrganization("/")).resolves.toEqual({
      user: { id: "u1", name: "Ada", email: "ada@example.com" },
      organizationId: "org1",
    });
  });
});
