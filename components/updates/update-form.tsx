"use client";

import Link from "next/link";
import { useActionState } from "react";

import {
  saveDraftAction,
  type UpdateFormState,
} from "@/app/projects/[id]/updates/actions";
import { Button, buttonVariants } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

// Kept in step with lib/updates.ts, which the client can't import.
const maxSectionLength = 10_000;

const sections = [
  {
    name: "doneThisWeek",
    label: "Done this week",
    hint: "What the team finished or moved forward. Required to publish.",
  },
  {
    name: "nextWeek",
    label: "Next week",
    hint: "What's planned next. Required to publish.",
  },
  {
    name: "risksBlockers",
    label: "Risks / blockers",
    hint: "Anything that could slow things down. Optional.",
  },
] as const;

export type UpdateFormValues = Record<
  (typeof sections)[number]["name"],
  string
>;

export function UpdateForm({
  projectId,
  updateId,
  initial,
  justCreated = false,
  published = false,
}: {
  projectId: string;
  updateId: string | null;
  initial: UpdateFormValues;
  justCreated?: boolean;
  /** Editing a published update rather than a draft. */
  published?: boolean;
}) {
  const [state, action, pending] = useActionState<UpdateFormState, FormData>(
    saveDraftAction.bind(null, projectId, updateId),
    null,
  );
  const values = state?.values ?? initial;
  const saved = state ? state.saved : justCreated;

  return (
    <form action={action} className="space-y-5">
      {sections.map((section) => (
        <div key={section.name} className="space-y-2">
          <Label htmlFor={section.name}>{section.label}</Label>
          <p
            id={`${section.name}-hint`}
            className="text-sm text-muted-foreground"
          >
            {section.hint}
          </p>
          <Textarea
            id={section.name}
            name={section.name}
            rows={5}
            maxLength={maxSectionLength}
            defaultValue={values[section.name]}
            aria-describedby={`${section.name}-hint`}
            aria-invalid={state?.field === section.name || undefined}
          />
        </div>
      ))}
      {state?.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      {saved && !published && !state?.error && (
        <p role="status" className="text-sm text-muted-foreground">
          Draft saved. Only the project&apos;s leads can see it.
        </p>
      )}
      <div className="flex flex-col gap-3 sm:flex-row">
        {published ? (
          <>
            <Button
              type="submit"
              name="intent"
              value="edit"
              className="h-11 px-4"
              disabled={pending}
            >
              Save changes
            </Button>
            <Link
              href={`/projects/${projectId}/updates/${updateId}`}
              className={cn(
                buttonVariants({ variant: "outline" }),
                "h-11 px-4",
              )}
            >
              Cancel
            </Link>
          </>
        ) : (
          <DraftButtons projectId={projectId} pending={pending} />
        )}
      </div>
    </form>
  );
}

function DraftButtons({
  projectId,
  pending,
}: {
  projectId: string;
  pending: boolean;
}) {
  return (
    <>
      <Button
        type="submit"
        name="intent"
        value="publish"
        className="h-11 px-4"
        disabled={pending}
      >
        Publish
      </Button>
      <Button
        type="submit"
        name="intent"
        value="save"
        variant="outline"
        className="h-11 px-4"
        disabled={pending}
      >
        Save draft
      </Button>
      <Link
        href={`/projects/${projectId}`}
        className={cn(buttonVariants({ variant: "outline" }), "h-11 px-4")}
      >
        Back to project
      </Link>
    </>
  );
}
