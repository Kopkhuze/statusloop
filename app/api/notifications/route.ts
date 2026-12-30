import { NextResponse } from "next/server";

import { getOrgAccess } from "@/lib/access";
import { countUnread, countUnreadElsewhere } from "@/lib/notifications";

// Polled every 45 seconds by the bell and the organization switcher: the
// signed-in user's unread count in their active organization and in each of
// their other organizations.
export async function GET() {
  const access = await getOrgAccess();
  if (!access) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }
  const [unread, otherOrgs] = await Promise.all([
    countUnread(access),
    countUnreadElsewhere(access),
  ]);
  return NextResponse.json(
    { unread, otherOrgs },
    { headers: { "cache-control": "no-store" } },
  );
}
