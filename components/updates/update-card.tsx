import Link from "next/link";

import type { UpdateItem } from "@/lib/updates";

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
});

const timeFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

const sections = [
  ["doneThisWeek", "Done this week"],
  ["nextWeek", "Next week"],
  ["risksBlockers", "Risks / blockers"],
] as const;

export function UpdateCard({
  update,
  href,
}: {
  update: UpdateItem;
  /** Links the date to the update's own page. */
  href?: string;
}) {
  const date = update.publishedAt && (
    <time dateTime={update.publishedAt.toISOString()}>
      {dateFormat.format(update.publishedAt)}
    </time>
  );
  return (
    <article className="space-y-3 rounded-xl border p-4">
      <header className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <p className="font-medium">{update.authorName}</p>
        <p className="text-sm text-muted-foreground">
          {href ? (
            <Link href={href} className="underline-offset-4 hover:underline">
              {date}
            </Link>
          ) : (
            date
          )}
          {update.editedAt && (
            <> · edited {timeFormat.format(update.editedAt)}</>
          )}
        </p>
      </header>
      <dl className="space-y-3">
        {sections.map(([field, label]) => (
          <div key={field} className="space-y-1">
            <dt className="text-sm font-medium text-muted-foreground">
              {label}
            </dt>
            <dd className="break-words whitespace-pre-line">
              {update[field] || (
                <span className="text-muted-foreground">None</span>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </article>
  );
}
