import Link from "next/link";
import { Suspense } from "react";

import { RoleBadge } from "@/components/projects/role-badge";
import { buttonVariants } from "@/components/ui/button";
import { canInOrg, requireOrgAccess } from "@/lib/access";
import { listProjects } from "@/lib/projects";
import { cn } from "@/lib/utils";

// The home page: the active organization's projects the user can see.
export default function ProjectsPage() {
  return (
    <Suspense>
      <Projects />
    </Suspense>
  );
}

async function Projects() {
  const access = await requireOrgAccess("/");
  const projects = await listProjects(access);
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
                <RoleBadge role={project.role} className="mt-0.5" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
