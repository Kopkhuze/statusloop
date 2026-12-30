import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { UpdateForm } from "@/components/updates/update-form";
import { requireProjectPermission } from "@/lib/access";
import { getDraft } from "@/lib/updates";

export const metadata: Metadata = { title: "Edit draft · Statusloop" };

type Props = PageProps<"/projects/[id]/updates/[updateId]/edit">;

export default function EditDraftPage({ params, searchParams }: Props) {
  return (
    <Suspense>
      <EditDraft params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function EditDraft({ params, searchParams }: Props) {
  const { id, updateId } = await params;
  // Drafts are for the project's leads only; everyone else gets not-found.
  const access = await requireProjectPermission(
    id,
    "draft:write",
    `/projects/${id}/updates/${updateId}/edit`,
  );
  const draft = await getDraft(access, updateId);
  if (!draft) {
    notFound();
  }
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <header className="space-y-1">
        <p className="text-sm text-muted-foreground break-words">
          {access.project.name}
        </p>
        <h1 className="font-heading text-2xl font-semibold">Edit draft</h1>
        <p className="text-sm text-muted-foreground">
          Started by {draft.authorName}
        </p>
      </header>
      <UpdateForm
        projectId={id}
        updateId={draft.id}
        initial={draft}
        justCreated={(await searchParams).saved === "1"}
      />
    </div>
  );
}
