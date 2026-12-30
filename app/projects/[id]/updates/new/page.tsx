import type { Metadata } from "next";
import { Suspense } from "react";

import { UpdateForm } from "@/components/updates/update-form";
import { requireProjectPermission } from "@/lib/access";

export const metadata: Metadata = { title: "New update · Statusloop" };

export default function NewUpdatePage({
  params,
}: PageProps<"/projects/[id]/updates/new">) {
  return (
    <Suspense>
      <NewUpdate params={params} />
    </Suspense>
  );
}

async function NewUpdate({
  params,
}: Pick<PageProps<"/projects/[id]/updates/new">, "params">) {
  const { id } = await params;
  // Only the project's leads may write updates; others get not-found.
  const { project } = await requireProjectPermission(
    id,
    "draft:write",
    `/projects/${id}/updates/new`,
  );
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <header className="space-y-1">
        <p className="text-sm text-muted-foreground break-words">
          {project.name}
        </p>
        <h1 className="font-heading text-2xl font-semibold">New update</h1>
      </header>
      <UpdateForm
        projectId={project.id}
        updateId={null}
        initial={{ doneThisWeek: "", nextWeek: "", risksBlockers: "" }}
      />
    </div>
  );
}
