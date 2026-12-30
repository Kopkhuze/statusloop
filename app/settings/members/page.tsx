import type { Metadata } from "next";
import { Suspense } from "react";

import { InviteForm } from "@/components/members/invite-form";
import { MemberRow } from "@/components/members/member-row";
import { PendingInvitationRow } from "@/components/members/pending-invitation-row";
import { requireOrgPermission } from "@/lib/access";
import { listPendingInvitations } from "@/lib/invitations";
import { listMembers } from "@/lib/members";

export const metadata: Metadata = { title: "Members · Statusloop" };

export default function MembersPage() {
  return (
    <Suspense>
      <Members />
    </Suspense>
  );
}

const roleLabels = { admin: "Admin", lead: "Lead", stakeholder: "Stakeholder" };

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
  const [members, invitations] = await Promise.all([
    listMembers(access),
    listPendingInvitations(access),
  ]);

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

      <section aria-labelledby="invite-heading" className="space-y-3">
        <h2 id="invite-heading" className="font-heading text-lg font-semibold">
          Invite someone
        </h2>
        <InviteForm />
      </section>

      {invitations.length > 0 && (
        <section aria-labelledby="pending-heading" className="space-y-3">
          <h2
            id="pending-heading"
            className="font-heading text-lg font-semibold"
          >
            Pending invitations
          </h2>
          <ul className="divide-y rounded-xl border">
            {invitations.map((invitation) => (
              <PendingInvitationRow
                key={invitation.id}
                id={invitation.id}
                email={invitation.email}
                roleLabel={roleLabels[invitation.role]}
                expiry={joinedFormat.format(invitation.expiresAt)}
                expired={invitation.expired}
              />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
