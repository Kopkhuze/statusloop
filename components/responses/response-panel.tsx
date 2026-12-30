"use client";

import { CheckIcon } from "lucide-react";
import { useState, useTransition } from "react";

import { respondAction } from "@/app/projects/[id]/updates/[updateId]/actions";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ratingLabels, ratingNames, type Rating } from "@/lib/ratings";
import { cn } from "@/lib/utils";

const ratingStyles: Record<Rating, string> = {
  on_track:
    "aria-pressed:border-emerald-600 aria-pressed:bg-emerald-600 aria-pressed:text-white dark:aria-pressed:border-emerald-500 dark:aria-pressed:bg-emerald-500 dark:aria-pressed:text-emerald-950",
  at_risk:
    "aria-pressed:border-amber-500 aria-pressed:bg-amber-500 aria-pressed:text-amber-950",
  off_track:
    "aria-pressed:border-red-600 aria-pressed:bg-red-600 aria-pressed:text-white dark:aria-pressed:border-red-500 dark:aria-pressed:bg-red-500 dark:aria-pressed:text-red-950",
};

export function ResponsePanel({
  projectId,
  updateId,
  initialRating,
  initialComment,
}: {
  projectId: string;
  updateId: string;
  initialRating: Rating | null;
  initialComment: string;
}) {
  const [rating, setRating] = useState<Rating | null>(initialRating);
  const [comment, setComment] = useState(initialComment);
  const [savedComment, setSavedComment] = useState(initialComment);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function save(nextRating: Rating, nextComment?: string) {
    setError(null);
    const previous = rating;
    setRating(nextRating);
    startTransition(async () => {
      const result = await respondAction(
        projectId,
        updateId,
        nextRating,
        nextComment,
      );
      if (result.error) {
        setError(result.error);
        setRating(previous);
      } else if (nextComment !== undefined) {
        setSavedComment(nextComment.trim());
      }
    });
  }

  return (
    <section
      aria-labelledby="respond-heading"
      className="space-y-4 rounded-xl border p-4"
    >
      <h2 id="respond-heading" className="font-heading text-lg font-semibold">
        How is this project doing?
      </h2>
      <div role="group" aria-label="Rating" className="grid grid-cols-3 gap-2">
        {ratingNames.map((name) => (
          <Button
            key={name}
            type="button"
            variant="outline"
            aria-pressed={rating === name}
            disabled={pending}
            onClick={() => save(name)}
            className={cn(
              "h-12 px-2 text-sm whitespace-normal",
              ratingStyles[name],
            )}
          >
            {rating === name && <CheckIcon aria-hidden />}
            {ratingLabels[name]}
          </Button>
        ))}
      </div>
      <div className="space-y-2">
        <Label htmlFor="response-comment">
          Comment <span className="text-muted-foreground">(optional)</span>
        </Label>
        <Textarea
          id="response-comment"
          rows={3}
          maxLength={2000}
          value={comment}
          onChange={(event) => setComment(event.target.value)}
          placeholder={rating ? "Anything to add?" : "Pick a rating first"}
          disabled={!rating}
        />
        <Button
          type="button"
          variant="outline"
          className="h-11 px-4"
          disabled={!rating || pending || comment.trim() === savedComment}
          onClick={() => rating && save(rating, comment)}
        >
          Save comment
        </Button>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : (
        rating && (
          <p role="status" className="text-sm text-muted-foreground">
            Your response is saved. You can change it at any time.
          </p>
        )
      )}
    </section>
  );
}
