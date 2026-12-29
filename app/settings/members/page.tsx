import type { Metadata } from "next";
import { Suspense } from "react";

import { MemberRow } from "@/components/members/member-row";
import { requireOrgPermission } from "@/lib/access";
import { listMembers } from "@/lib/members";

export const metadata: Metadata = { title: "Members · Statusloop" };

export default function MembersPage() {
  return (
    <Suspense>
      <Members />
    </Suspense>
  );
}

const joinedFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

async function Members() {
  // Leads and stakeholders get the not-found page.
  const access = await requireOrgPermission(
    "org:manage-members",
    "/settings/members",
  );
  const members = await listMembers(access);

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="font-heading text-2xl font-semibold">Members</h1>
        <p className="text-muted-foreground">
          Admins manage members and roles. Leads create and run projects.
          Stakeholders follow the projects they&apos;re added to.
        </p>
      </header>
      <ul className="divide-y rounded-xl border">
        {members.map((m) => (
          <MemberRow
            key={m.memberId}
            memberId={m.memberId}
            name={m.name}
            email={m.email}
            role={m.role}
            joined={joinedFormat.format(m.joinedAt)}
            isYou={m.userId === access.user.id}
          />
        ))}
      </ul>
    </div>
  );
}
