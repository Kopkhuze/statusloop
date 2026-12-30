import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { UpdateForm } from "@/components/updates/update-form";
import { requireProjectPermission } from "@/lib/access";
import { can } from "@/lib/permissions";
import { getDraft, getPublished } from "@/lib/updates";

export const metadata: Metadata = { title: "Edit update · Statusloop" };

type Props = PageProps<"/projects/[id]/updates/[updateId]/edit">;

export default function EditUpdatePage({ params, searchParams }: Props) {
  return (
    <Suspense>
      <EditUpdate params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function EditUpdate({ params, searchParams }: Props) {
  const { id, updateId } = await params;
  // Only the project's leads may edit updates; everyone else gets not-found.
  const access = await requireProjectPermission(
    id,
    "draft:write",
    `/projects/${id}/updates/${updateId}/edit`,
  );

  const draft = await getDraft(access, updateId);
  const published =
    !draft && can(access.facts, "update:edit-published")
      ? await getPublished(access, updateId)
      : null;
  const update = draft ?? published;
  if (!update) {
    notFound();
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <header className="space-y-1">
        <p className="text-sm break-words text-muted-foreground">
          {access.project.name}
        </p>
        <h1 className="font-heading text-2xl font-semibold">
          {draft ? "Edit draft" : "Edit update"}
        </h1>
        <p className="text-sm text-muted-foreground">
          {draft
            ? `Started by ${update.authorName}`
            : "The current version is kept under previous versions."}
        </p>
      </header>
      <UpdateForm
        projectId={id}
        updateId={update.id}
        initial={update}
        published={!draft}
        justCreated={(await searchParams).saved === "1"}
      />
    </div>
  );
}
