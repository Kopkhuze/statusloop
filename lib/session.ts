import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";
import { loginUrl } from "@/lib/return-to";

export type CurrentUser = { id: string; name: string; email: string };

// The signed-in user, or null. Reads the request, so call it from a
// component inside a <Suspense> boundary.
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return null;
  }
  const { id, name, email } = session.user;
  return { id, name, email };
}

// Every app page calls this on the server; Proxy's redirect is only a quick
// first check. `returnTo` is the page to come back to after logging in.
export async function requireUser(returnTo: string): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect(loginUrl(returnTo));
  }
  return user;
}
