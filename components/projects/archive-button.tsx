"use client";

import { useState, useTransition } from "react";

import { setProjectArchivedAction } from "@/app/projects/[id]/actions";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

export function ArchiveButton({
  projectId,
  archived,
}: {
  projectId: string;
  archived: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const run = (archive: boolean) =>
    startTransition(async () => {
      const result = await setProjectArchivedAction(projectId, archive);
      setError(result.error ?? null);
    });

  return (
    <div className="space-y-2">
      {archived ? (
        <Button
          variant="outline"
          className="h-11 px-4"
          disabled={pending}
          onClick={() => run(false)}
        >
          Unarchive project
        </Button>
      ) : (
        <AlertDialog open={open} onOpenChange={setOpen}>
          <AlertDialogTrigger
            render={
              <Button
                variant="outline"
                className="h-11 px-4"
                disabled={pending}
              />
            }
          >
            Archive project
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Archive this project?</AlertDialogTitle>
              <AlertDialogDescription>
                It becomes read-only and is hidden from the projects list. Its
                history is kept, and you can unarchive it later.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className="h-11">Cancel</AlertDialogCancel>
              <AlertDialogAction
                className="h-11"
                onClick={() => {
                  setOpen(false);
                  run(true);
                }}
              >
                Archive
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
