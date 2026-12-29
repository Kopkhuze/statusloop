import { Suspense } from "react";

import { RoleBadge } from "@/components/projects/role-badge";
import { requireProjectPermission } from "@/lib/access";
import { listProjectMembers } from "@/lib/projects";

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
  const members = await listProjectMembers(access, project.id);

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <h1 className="font-heading text-2xl font-semibold break-words">
          {project.name}
        </h1>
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
              className="flex min-h-11 items-center justify-between gap-3 px-4 py-2"
            >
              <span className="min-w-0 break-words">{member.name}</span>
              <RoleBadge role={member.projectRole} />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
