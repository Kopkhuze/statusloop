"use client";

import { useState, useTransition } from "react";

import {
  changeMemberRoleAction,
  removeMemberAction,
} from "@/app/settings/members/actions";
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
import type { OrgRole } from "@/lib/org-roles";

const roleOptions: { value: OrgRole; label: string }[] = [
  { value: "admin", label: "Admin" },
  { value: "lead", label: "Lead" },
  { value: "stakeholder", label: "Stakeholder" },
];

export type MemberRowProps = {
  memberId: string;
  name: string;
  email: string;
  role: OrgRole;
  joined: string;
  isYou: boolean;
};

export function MemberRow({
  memberId,
  name,
  email,
  role,
  joined,
  isYou,
}: MemberRowProps) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);

  function run(action: () => Promise<{ error?: string }>) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result?.error) {
        setError(result.error);
      }
    });
  }

  return (
    <li className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <p className="font-medium break-words">
          {name}
          {isYou && <span className="text-muted-foreground"> (you)</span>}
        </p>
        <p className="text-sm break-all text-muted-foreground">{email}</p>
        <p className="text-sm text-muted-foreground">Joined {joined}</p>
        {error && (
          <p role="alert" className="mt-1 text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
      <div className="flex items-center gap-2">
        <label className="sr-only" htmlFor={`role-${memberId}`}>
          Role for {name}
        </label>
        <select
          id={`role-${memberId}`}
          className="h-11 min-w-0 flex-1 rounded-lg border border-input bg-background px-3 text-sm sm:flex-none"
          value={role}
          disabled={pending}
          onChange={(event) =>
            run(() => changeMemberRoleAction(memberId, event.target.value))
          }
        >
          {roleOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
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
            Remove
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>
                {isYou ? "Leave this organization?" : `Remove ${name}?`}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {isYou
                  ? "You'll lose access to its projects right away."
                  : "They'll lose access to the organization and its projects right away. Their past responses are kept."}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className="h-11">Cancel</AlertDialogCancel>
              <AlertDialogAction
                variant="destructive"
                className="h-11"
                onClick={() => {
                  setOpen(false);
                  run(() => removeMemberAction(memberId));
                }}
              >
                {isYou ? "Leave" : "Remove"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </li>
  );
}
