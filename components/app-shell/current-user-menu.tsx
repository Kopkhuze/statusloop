import { getCurrentUser } from "@/lib/session";

import { UserMenu } from "./user-menu";

// Reads the session, so render it inside a <Suspense> boundary. Shows
// nothing to logged-out visitors (on the login and sign-up pages).
export async function CurrentUserMenu() {
  const user = await getCurrentUser();
  return user ? <UserMenu name={user.name} /> : null;
}
