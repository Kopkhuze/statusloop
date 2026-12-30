import type { UpdateItem } from "@/lib/updates";

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
});

const sections = [
  ["doneThisWeek", "Done this week"],
  ["nextWeek", "Next week"],
  ["risksBlockers", "Risks / blockers"],
] as const;

export function UpdateCard({ update }: { update: UpdateItem }) {
  return (
    <article className="space-y-3 rounded-xl border p-4">
      <header className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <p className="font-medium">{update.authorName}</p>
        {update.publishedAt && (
          <time
            dateTime={update.publishedAt.toISOString()}
            className="text-sm text-muted-foreground"
          >
            {dateFormat.format(update.publishedAt)}
          </time>
        )}
      </header>
      <dl className="space-y-3">
        {sections.map(([field, label]) => (
          <div key={field} className="space-y-1">
            <dt className="text-sm font-medium text-muted-foreground">
              {label}
            </dt>
            <dd className="whitespace-pre-line break-words">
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
