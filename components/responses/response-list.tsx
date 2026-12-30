import { ratingLabels, ratingNames } from "@/lib/ratings";
import type { UpdateResponses } from "@/lib/responses";
import { cn } from "@/lib/utils";

import { RatingBadge, ratingDot } from "./rating-badge";

const timeFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

export function ResponseList({ data }: { data: UpdateResponses }) {
  const { counts, responses, notResponded } = data;
  return (
    <section aria-labelledby="responses-heading" className="space-y-4">
      <h2 id="responses-heading" className="font-heading text-lg font-semibold">
        Responses
      </h2>

      <dl className="grid grid-cols-3 gap-2">
        {ratingNames.map((rating) => (
          <div key={rating} className="rounded-xl border p-3 text-center">
            <dt className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
              <span
                aria-hidden
                className={cn("size-2 rounded-full", ratingDot[rating])}
              />
              {ratingLabels[rating]}
            </dt>
            <dd className="font-heading text-2xl font-semibold">
              {counts[rating]}
            </dd>
          </div>
        ))}
      </dl>

      {responses.length === 0 ? (
        <p className="text-muted-foreground">No responses yet.</p>
      ) : (
        <ul className="divide-y rounded-xl border">
          {responses.map((r) => (
            <li key={r.userId} className="space-y-1 px-4 py-3">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="font-medium break-words">{r.name}</span>
                <RatingBadge rating={r.rating} />
                <span className="text-xs text-muted-foreground">
                  {timeFormat.format(r.updatedAt)}
                  {r.edited && " · edited"}
                </span>
              </div>
              {r.comment && (
                <p className="break-words whitespace-pre-line">{r.comment}</p>
              )}
            </li>
          ))}
        </ul>
      )}

      {notResponded && notResponded.length > 0 && (
        <div className="space-y-2 rounded-xl bg-muted/50 p-3">
          <h3 className="text-sm font-medium">
            Not responded yet{" "}
            <span className="text-muted-foreground">(only leads see this)</span>
          </h3>
          <ul className="flex flex-wrap gap-2">
            {notResponded.map((person) => (
              <li
                key={person.userId}
                className="rounded-full border bg-background px-2.5 py-0.5 text-sm"
              >
                {person.name}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
