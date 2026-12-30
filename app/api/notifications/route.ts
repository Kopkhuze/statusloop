import { NextResponse } from "next/server";

import { getOrgAccess } from "@/lib/access";
import { countUnread } from "@/lib/notifications";

// Polled by the bell every 45 seconds: the signed-in user's unread count in
// their active organization.
export async function GET() {
  const access = await getOrgAccess();
  if (!access) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }
  return NextResponse.json(
    { unread: await countUnread(access) },
    { headers: { "cache-control": "no-store" } },
  );
}
