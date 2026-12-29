import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";
import { continueUrl, loginUrl } from "@/lib/return-to";

export type CurrentUser = { id: string; name: string; email: string };

async function getSession() {
  return auth.api.getSession({ headers: await headers() });
}

// The signed-in user, or null. Reads the request, so call it from a
// component inside a <Suspense> boundary.
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const session = await getSession();
  if (!session) {
    return null;
  }
  const { id, name, email } = session.user;
  return { id, name, email };
}

// Every app page calls this or requireActiveOrganization() on the server;
// Proxy's redirect is only a quick first check. `returnTo` is the page to come
// back to after logging in.
export async function requireUser(returnTo: string): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect(loginUrl(returnTo));
  }
  return user;
}

// For pages inside an organization. Someone without an active organization
// goes through /onboarding/continue, which activates their first one or asks
// them to create one.
export async function requireActiveOrganization(
  returnTo: string,
): Promise<{ user: CurrentUser; organizationId: string }> {
  const session = await getSession();
  if (!session) {
    redirect(loginUrl(returnTo));
  }
  const organizationId = session.session.activeOrganizationId;
  if (!organizationId) {
    redirect(continueUrl(returnTo));
  }
  const { id, name, email } = session.user;
  return { user: { id, name, email }, organizationId };
}

// Whether the signed-in user has an active organization, has organizations
// but none active, or belongs to none yet. Redirects visitors to login.
export async function getActiveOrganizationState(
  returnTo: string,
): Promise<"active" | "inactive" | "none"> {
  const requestHeaders = await headers();
  const session = await auth.api.getSession({ headers: requestHeaders });
  if (!session) {
    redirect(loginUrl(returnTo));
  }
  if (session.session.activeOrganizationId) {
    return "active";
  }
  const organizations = await auth.api.listOrganizations({
    headers: requestHeaders,
  });
  return organizations.length > 0 ? "inactive" : "none";
}
