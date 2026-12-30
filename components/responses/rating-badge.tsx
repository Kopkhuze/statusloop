import { ratingLabels, type Rating } from "@/lib/ratings";
import { cn } from "@/lib/utils";

// A dot plus the label, so the rating doesn't rely on colour alone.
export const ratingDot: Record<Rating, string> = {
  on_track: "bg-emerald-600 dark:bg-emerald-500",
  at_risk: "bg-amber-500",
  off_track: "bg-red-600 dark:bg-red-500",
};

export function RatingBadge({
  rating,
  className,
}: {
  rating: Rating;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium",
        className,
      )}
    >
      <span
        aria-hidden
        className={cn("size-2 rounded-full", ratingDot[rating])}
      />
      {ratingLabels[rating]}
    </span>
  );
}
