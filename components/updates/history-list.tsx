"use client";

import Link from "next/link";
import { useState, useTransition } from "react";

import { loadMoreHistoryAction } from "@/app/projects/[id]/actions";
import { ratingDot } from "@/components/responses/rating-badge";
import { Button } from "@/components/ui/button";
import type { HistoryItem } from "@/lib/history";
import { ratingLabels, ratingNames } from "@/lib/ratings";
import { cn } from "@/lib/utils";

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

export function HistoryList({
  projectId,
  initialItems,
  initialCursor,
}: {
  projectId: string;
  initialItems: HistoryItem[];
  initialCursor: string | null;
}) {
  const [items, setItems] = useState(initialItems);
  const [cursor, setCursor] = useState(initialCursor);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (items.length === 0) {
    return (
      <p className="rounded-xl border border-dashed px-4 py-6 text-center text-muted-foreground">
        No updates yet.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <ol className="space-y-3">
        {items.map((item) => (
          <li key={item.id}>
            <Link
              href={`/projects/${projectId}/updates/${item.id}`}
              className="block space-y-3 rounded-xl border p-4 outline-none hover:bg-muted/40 focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <span className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <span className="font-medium">{item.authorName}</span>
                <span className="text-sm text-muted-foreground">
                  {item.publishedAt && dateFormat.format(item.publishedAt)}
                  {item.editedAt && " · edited"}
                </span>
              </span>
              {sections.map(([field, label]) => (
                <span key={field} className="block space-y-0.5">
                  <span className="block text-sm font-medium text-muted-foreground">
                    {label}
                  </span>
                  <span className="line-clamp-3 break-words whitespace-pre-line">
                    {item[field] || (
                      <span className="text-muted-foreground">None</span>
                    )}
                  </span>
                </span>
              ))}
              <span className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                {ratingNames.map((rating) => (
                  <span
                    key={rating}
                    className="inline-flex items-center gap-1.5"
                  >
                    <span
                      aria-hidden
                      className={cn("size-2 rounded-full", ratingDot[rating])}
                    />
                    {ratingLabels[rating]}{" "}
                    <span className="font-semibold">{item.counts[rating]}</span>
                  </span>
                ))}
              </span>
            </Link>
          </li>
        ))}
      </ol>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {cursor && (
        <Button
          variant="outline"
          className="h-11 w-full"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              try {
                const page = await loadMoreHistoryAction(projectId, cursor);
                setItems((current) => [...current, ...page.items]);
                setCursor(page.nextCursor);
                setError(null);
              } catch {
                setError("Couldn't load more updates. Try again.");
              }
            })
          }
        >
          {pending ? "Loading…" : "Load more"}
        </Button>
      )}
    </div>
  );
}
