import { headers } from "next/headers";

import { getOrgAccess } from "@/lib/access";
import { auth } from "@/lib/auth";
import { listMemberships } from "@/lib/memberships";
import { countUnreadElsewhere } from "@/lib/notifications";

import { OrgSwitcher } from "./org-switcher";

// Reads the session, so render it inside a <Suspense> boundary. Hidden unless
// the user belongs to more than one organization.
export async function CurrentOrgSwitcher() {
  const session = await auth.api.getSession({ headers: await headers() });
  const activeOrganizationId = session?.session.activeOrganizationId;
  if (!session || !activeOrganizationId) {
    return null;
  }
  const memberships = await listMemberships(session.user.id);
  if (memberships.length < 2) {
    return null;
  }
  const access = await getOrgAccess();
  return (
    <OrgSwitcher
      memberships={memberships}
      activeOrganizationId={activeOrganizationId}
      initialOtherUnread={access ? await countUnreadElsewhere(access) : {}}
    />
  );
}
