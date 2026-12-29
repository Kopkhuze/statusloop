import { canInOrg, getOrgAccess } from "@/lib/access";
import { getCurrentUser } from "@/lib/session";

import { UserMenu } from "./user-menu";

// Reads the session, so render it inside a <Suspense> boundary. Shows
// nothing to logged-out visitors (on the login and sign-up pages).
export async function CurrentUserMenu() {
  const user = await getCurrentUser();
  if (!user) {
    return null;
  }
  const access = await getOrgAccess();
  return (
    <UserMenu
      name={user.name}
      canManageMembers={
        access !== null && canInOrg(access, "org:manage-members")
      }
    />
  );
}
