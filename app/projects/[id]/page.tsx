import { Suspense } from "react";

import { requireProjectPermission } from "@/lib/access";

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
  const { project } = await requireProjectPermission(
    id,
    "project:view",
    `/projects/${id}`,
  );
  return (
    <div className="space-y-2">
      <h1 className="font-heading text-2xl font-semibold break-words">
        {project.name}
      </h1>
      {project.description && (
        <p className="whitespace-pre-line text-muted-foreground">
          {project.description}
        </p>
      )}
    </div>
  );
}
