import { Suspense } from "react";

import { AddPeople } from "@/components/project-members/add-people";
import { InviteToProject } from "@/components/project-members/invite-to-project";
import { RemoveMemberButton } from "@/components/project-members/remove-member-button";
import { ArchiveButton } from "@/components/projects/archive-button";
import { RoleBadge } from "@/components/projects/role-badge";
import { requireProjectPermission } from "@/lib/access";
import { can } from "@/lib/permissions";
import { listPendingProjectInvitations } from "@/lib/project-invitations";
import { listAddableMembers } from "@/lib/project-members";
import { listProjectMembers } from "@/lib/projects";

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

export default function ProjectPage({ params }: PageProps<"/projects/[id]">) {
  return (
    <Suspense>
      <Project params={params} />
    </Suspense>
  );
}

async function Project({
  params,
}: Pick<PageProps<"/projects/[id]">, "params">) {
  const { id } = await params;
  // People who can't see the project get the not-found page.
  const access = await requireProjectPermission(
    id,
    "project:view",
    `/projects/${id}`,
  );
  const { project } = access;
  const archived = project.archivedAt !== null;
  const canManageMembers = can(access.facts, "project:manage-members");
  const canArchive = can(
    access.facts,
    archived ? "project:unarchive" : "project:archive",
  );
  const [members, candidates, invitations] = await Promise.all([
    listProjectMembers(access, project.id),
    canManageMembers ? listAddableMembers(access) : [],
    canManageMembers ? listPendingProjectInvitations(access) : [],
  ]);

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <h1 className="font-heading text-2xl font-semibold break-words">
          {project.name}
        </h1>
        {archived && (
          <p className="inline-flex rounded-full bg-muted px-2.5 py-0.5 text-sm font-medium">
            Archived · read-only
          </p>
        )}
        {project.description && (
          <p className="whitespace-pre-line break-words text-muted-foreground">
            {project.description}
          </p>
        )}
      </header>

      <section aria-labelledby="updates-heading" className="space-y-2">
        <h2 id="updates-heading" className="font-heading text-lg font-semibold">
          Updates
        </h2>
        <p className="rounded-xl border border-dashed px-4 py-6 text-center text-muted-foreground">
          No updates yet.
        </p>
      </section>

      <section aria-labelledby="members-heading" className="space-y-2">
        <h2 id="members-heading" className="font-heading text-lg font-semibold">
          Members
        </h2>
        <ul className="divide-y rounded-xl border">
          {members.map((member) => (
            <li
              key={member.userId}
              className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-2"
            >
              <span className="min-w-0 flex-1 break-words">{member.name}</span>
              <RoleBadge role={member.projectRole} />
              {canManageMembers && (
                <RemoveMemberButton
                  projectId={project.id}
                  userId={member.userId}
                  name={member.name}
                />
              )}
            </li>
          ))}
        </ul>
      </section>

      {canManageMembers && (
        <section aria-labelledby="add-heading" className="space-y-3">
          <h2 id="add-heading" className="font-heading text-lg font-semibold">
            Add people
          </h2>
          <AddPeople projectId={project.id} candidates={candidates} />
        </section>
      )}

      {canManageMembers && (
        <section aria-labelledby="invite-heading" className="space-y-3">
          <h2
            id="invite-heading"
            className="font-heading text-lg font-semibold"
          >
            Invite someone new
          </h2>
          <InviteToProject
            projectId={project.id}
            pending={invitations.map((invite) => ({
              id: invite.id,
              email: invite.email,
              expiry: dateFormat.format(invite.expiresAt),
              expired: invite.expired,
            }))}
          />
        </section>
      )}
      {canArchive && (
        <section aria-label="Archive" className="border-t pt-6">
          <ArchiveButton projectId={project.id} archived={archived} />
        </section>
      )}
    </div>
  );
}
