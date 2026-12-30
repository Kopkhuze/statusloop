import Link from "next/link";
import { Suspense } from "react";

import { RoleBadge } from "@/components/projects/role-badge";
import { buttonVariants } from "@/components/ui/button";
import { canInOrg, requireOrgAccess } from "@/lib/access";
import { listProjects } from "@/lib/projects";
import { cn } from "@/lib/utils";

// The home page: the active organization's projects the user can see.
export default function ProjectsPage({ searchParams }: PageProps<"/">) {
  return (
    <Suspense>
      <Projects searchParams={searchParams} />
    </Suspense>
  );
}

async function Projects({
  searchParams,
}: Pick<PageProps<"/">, "searchParams">) {
  const showArchived = (await searchParams).archived === "1";
  const access = await requireOrgAccess(showArchived ? "/?archived=1" : "/");
  const projects = await listProjects(access, {
    includeArchived: showArchived,
  });
  const canCreate = canInOrg(access, "project:create");

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <h1 className="font-heading text-2xl font-semibold">Projects</h1>
        {canCreate && (
          <Link
            href="/projects/new"
            className={cn(buttonVariants(), "h-11 px-4")}
          >
            New project
          </Link>
        )}
      </div>

      {projects.length === 0 ? (
        <p className="text-muted-foreground">
          {canCreate
            ? "No projects yet. Create one to start posting updates."
            : "You're not on any projects yet. A project lead can add you."}
        </p>
      ) : (
        <ul className="divide-y rounded-xl border">
          {projects.map((project) => (
            <li key={project.id}>
              <Link
                href={`/projects/${project.id}`}
                className="flex min-h-11 items-start justify-between gap-3 px-4 py-3 outline-none hover:bg-muted/50 focus-visible:bg-muted/50"
              >
                <span className="min-w-0">
                  <span className="block font-medium break-words">
                    {project.name}
                  </span>
                  {project.description && (
                    <span className="line-clamp-2 text-sm text-muted-foreground">
                      {project.description}
                    </span>
                  )}
                </span>
                <span className="mt-0.5 flex shrink-0 flex-col items-end gap-1">
                  <RoleBadge role={project.role} />
                  {project.archived && (
                    <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium">
                      Archived
                    </span>
                  )}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <Link
        href={showArchived ? "/" : "/?archived=1"}
        className="inline-flex min-h-11 items-center text-sm font-medium underline underline-offset-4"
      >
        {showArchived ? "Hide archived projects" : "Show archived projects"}
      </Link>
    </div>
  );
}
