import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

import { loginUrl } from "@/lib/return-to";

const publicPaths = ["/login", "/sign-up"];
// Invitation links: the page itself shows nothing until the recipient signs in.
const publicPrefixes = ["/invite/"];

// A quick redirect for visitors with no session cookie. It doesn't check that
// the session is valid; pages do that on the server with requireUser().
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (
    publicPaths.includes(pathname) ||
    publicPrefixes.some((prefix) => pathname.startsWith(prefix)) ||
    getSessionCookie(request)
  ) {
    return NextResponse.next();
  }
  return NextResponse.redirect(
    new URL(loginUrl(pathname + search), request.url),
  );
}

export const config = {
  // Skip the auth API, Next.js internals and static files.
  matcher: ["/((?!api/auth|_next/static|_next/image|favicon.ico).*)"],
};
