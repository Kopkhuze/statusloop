import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { requireProjectPermission } from "@/lib/access";
import {
  getPublished,
  listRevisions,
  sectionLabels,
  type UpdateSections,
} from "@/lib/updates";

export const metadata: Metadata = { title: "Previous versions · Statusloop" };

type Props = PageProps<"/projects/[id]/updates/[updateId]/versions">;

const timeFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

const fields = Object.keys(sectionLabels) as (keyof UpdateSections)[];

export default function VersionsPage({ params }: Props) {
  return (
    <Suspense>
      <Versions params={params} />
    </Suspense>
  );
}

async function Versions({ params }: Pick<Props, "params">) {
  const { id, updateId } = await params;
  // Everyone who can view the update can see its previous versions.
  const access = await requireProjectPermission(
    id,
    "project:view",
    `/projects/${id}/updates/${updateId}/versions`,
  );
  const update = await getPublished(access, updateId);
  if (!update) {
    notFound();
  }
  const revisions = await listRevisions(access, updateId);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Link
        href={`/projects/${id}/updates/${updateId}`}
        className="inline-flex min-h-11 items-center text-sm text-muted-foreground hover:text-foreground"
      >
        ← Back to the update
      </Link>
      <h1 className="font-heading text-2xl font-semibold">Previous versions</h1>
      {revisions.length === 0 ? (
        <p className="text-muted-foreground">
          This update hasn&apos;t been edited.
        </p>
      ) : (
        <ol className="space-y-3">
          {revisions.map((revision) => (
            <li key={revision.revisionNumber}>
              <article className="space-y-3 rounded-xl border p-4">
                <header className="space-y-0.5">
                  <h2 className="font-medium">
                    Version {revision.revisionNumber}
                    {revision.revisionNumber === 1 && " (as first published)"}
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    Replaced by {revision.replacedBy} on{" "}
                    {timeFormat.format(revision.replacedAt)}
                  </p>
                </header>
                <dl className="space-y-3">
                  {fields.map((field) => (
                    <div key={field} className="space-y-1">
                      <dt className="text-sm font-medium text-muted-foreground">
                        {sectionLabels[field]}
                      </dt>
                      <dd className="break-words whitespace-pre-line">
                        {revision[field] || (
                          <span className="text-muted-foreground">None</span>
                        )}
                      </dd>
                    </div>
                  ))}
                </dl>
              </article>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
