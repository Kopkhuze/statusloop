import { APIError } from "better-auth/api";

import { auth } from "@/lib/auth";
import { listMemberships } from "@/lib/memberships";
import { maxSlugLength, slugPattern } from "@/lib/slug";

export type CreateOrganizationResult =
  | { ok: true; organizationId: string }
  | { ok: false; field: "name" | "slug" | null; error: string };

// Creates an organization for the signed-in user (from `requestHeaders`).
// Better Auth makes them its admin and sets it as their active organization.
export async function createOrganization(
  requestHeaders: Headers,
  input: { name: string; slug: string },
): Promise<CreateOrganizationResult> {
  const name = input.name.trim();
  const slug = input.slug.trim();

  if (!name) {
    return { ok: false, field: "name", error: "Enter a name." };
  }
  if (name.length > 100) {
    return {
      ok: false,
      field: "name",
      error: "Use a name of 100 characters or fewer.",
    };
  }
  if (
    slug.length < 2 ||
    slug.length > maxSlugLength ||
    !slugPattern.test(slug)
  ) {
    return {
      ok: false,
      field: "slug",
      error: `Use 2 to ${maxSlugLength} lowercase letters, numbers and single hyphens.`,
    };
  }

  try {
    const organization = await auth.api.createOrganization({
      body: { name, slug },
      headers: requestHeaders,
    });
    if (!organization) {
      return {
        ok: false,
        field: null,
        error: "Could not create the organization.",
      };
    }
    return { ok: true, organizationId: organization.id };
  } catch (error) {
    if (
      error instanceof APIError &&
      error.body?.code === "ORGANIZATION_ALREADY_EXISTS"
    ) {
      return {
        ok: false,
        field: "slug",
        error: "That URL is already taken. Try another.",
      };
    }
    throw error;
  }
}

// Makes another of the signed-in user's organizations active.
export async function switchOrganization(
  requestHeaders: Headers,
  organizationId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const notAMember = {
    ok: false,
    error: "You're not a member of that organization.",
  } as const;

  // Better Auth also refuses, but clears the active organization when it
  // does; checking first leaves the session as it was.
  const session = await auth.api.getSession({ headers: requestHeaders });
  if (!session) {
    return { ok: false, error: "You're not signed in." };
  }
  const memberships = await listMemberships(session.user.id);
  if (!memberships.some((m) => m.organizationId === organizationId)) {
    return notAMember;
  }

  try {
    await auth.api.setActiveOrganization({
      body: { organizationId },
      headers: requestHeaders,
    });
    return { ok: true };
  } catch (error) {
    if (error instanceof APIError) {
      return notAMember;
    }
    throw error;
  }
}
