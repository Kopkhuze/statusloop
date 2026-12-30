import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { ResponseList } from "@/components/responses/response-list";
import { ResponsePanel } from "@/components/responses/response-panel";
import { UpdateCard } from "@/components/updates/update-card";
import { buttonVariants } from "@/components/ui/button";
import { requireProjectPermission } from "@/lib/access";
import { can } from "@/lib/permissions";
import { getMyResponse, listResponses } from "@/lib/responses";
import { getPublished, listRevisions } from "@/lib/updates";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Update · Statusloop" };

type Props = PageProps<"/projects/[id]/updates/[updateId]">;

export default function UpdatePage({ params }: Props) {
  return (
    <Suspense>
      <Update params={params} />
    </Suspense>
  );
}

async function Update({ params }: Pick<Props, "params">) {
  const { id, updateId } = await params;
  const access = await requireProjectPermission(
    id,
    "project:view",
    `/projects/${id}/updates/${updateId}`,
  );
  const update = await getPublished(access, updateId);
  if (!update) {
    notFound();
  }
  const canRespond = can(access.facts, "response:submit");
  const [revisions, myResponse, responses] = await Promise.all([
    listRevisions(access, updateId),
    canRespond ? getMyResponse(access, updateId) : null,
    listResponses(access, updateId),
  ]);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Link
        href={`/projects/${id}`}
        className="inline-flex min-h-11 items-center text-sm text-muted-foreground hover:text-foreground"
      >
        ← {access.project.name}
      </Link>
      <UpdateCard update={update} />
      {canRespond && (
        <ResponsePanel
          projectId={id}
          updateId={updateId}
          initialRating={myResponse?.rating ?? null}
          initialComment={myResponse?.comment ?? ""}
        />
      )}
      {responses && <ResponseList data={responses} />}
      <div className="flex flex-col gap-3 sm:flex-row">
        {can(access.facts, "update:edit-published") && (
          <Link
            href={`/projects/${id}/updates/${updateId}/edit`}
            className={cn(buttonVariants(), "h-11 px-4")}
          >
            Edit
          </Link>
        )}
        {revisions.length > 0 && (
          <Link
            href={`/projects/${id}/updates/${updateId}/versions`}
            className={cn(buttonVariants({ variant: "outline" }), "h-11 px-4")}
          >
            Previous versions ({revisions.length})
          </Link>
        )}
      </div>
    </div>
  );
}
