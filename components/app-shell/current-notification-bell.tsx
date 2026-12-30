import { getOrgAccess } from "@/lib/access";
import { countUnread } from "@/lib/notifications";

import { NotificationBell } from "./notification-bell";

// Reads the session, so render it inside a <Suspense> boundary. Hidden
// outside an organization (logged out, or before creating one).
export async function CurrentNotificationBell() {
  const access = await getOrgAccess();
  if (!access) {
    return null;
  }
  return <NotificationBell initialUnread={await countUnread(access)} />;
}
