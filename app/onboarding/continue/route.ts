import { NextResponse, type NextRequest } from "next/server";

import { auth } from "@/lib/auth";
import { loginUrl, safeReturnTo, withNext } from "@/lib/return-to";

// Sends someone with no active organization on to the page they wanted,
// after making their first organization active, or to create one if they
// have none. It's a route handler because setting the active organization
// updates the session cookie, which a page render can't do.
export async function GET(request: NextRequest) {
  const next = safeReturnTo(request.nextUrl.searchParams.get("next"));
  const go = (path: string) =>
    NextResponse.redirect(new URL(path, request.url));

  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) {
    return go(loginUrl(next));
  }
  if (session.session.activeOrganizationId) {
    return go(next);
  }

  const organizations = await auth.api.listOrganizations({
    headers: request.headers,
  });
  if (organizations.length === 0) {
    return go(withNext("/onboarding", next));
  }

  const { headers } = await auth.api.setActiveOrganization({
    body: { organizationId: organizations[0].id },
    headers: request.headers,
    returnHeaders: true,
  });
  const response = go(next);
  for (const cookie of headers.getSetCookie()) {
    response.headers.append("set-cookie", cookie);
  }
  return response;
}
