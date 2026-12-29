import { NextResponse, type NextRequest } from "next/server";

import { auth } from "@/lib/auth";
import { listMemberships } from "@/lib/memberships";
import { loginUrl, safeReturnTo, withNext } from "@/lib/return-to";

// Sends someone whose session has no usable organization on to the page they
// wanted: their active organization if they're still a member of it,
// otherwise their first organization, otherwise the page to create one. It's
// a route handler because changing the active organization updates the
// session cookie, which a page render can't do.
export async function GET(request: NextRequest) {
  const next = safeReturnTo(request.nextUrl.searchParams.get("next"));
  const go = (path: string) =>
    NextResponse.redirect(new URL(path, request.url));

  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) {
    return go(loginUrl(next));
  }

  const memberships = await listMemberships(session.user.id);
  const activeId = session.session.activeOrganizationId;
  if (memberships.some((m) => m.organizationId === activeId)) {
    return go(next);
  }

  const { headers } = await auth.api.setActiveOrganization({
    // null clears an organization they're no longer a member of.
    body: { organizationId: memberships[0]?.organizationId ?? null },
    headers: request.headers,
    returnHeaders: true,
  });
  const response = go(
    memberships.length > 0 ? next : withNext("/onboarding", next),
  );
  for (const cookie of headers.getSetCookie()) {
    response.headers.append("set-cookie", cookie);
  }
  return response;
}
