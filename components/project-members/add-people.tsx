"use client";

import { useState, useTransition } from "react";

import { addProjectMemberAction } from "@/app/projects/[id]/actions";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import type { AddableMember } from "@/lib/project-members";

const selectClass =
  "h-11 w-full min-w-0 rounded-lg border border-input bg-background px-3 text-sm";

export function AddPeople({
  projectId,
  candidates,
}: {
  projectId: string;
  candidates: AddableMember[];
}) {
  const [userId, setUserId] = useState("");
  const [role, setRole] = useState("stakeholder");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const selected = candidates.find((c) => c.userId === userId);
  const canLead = selected?.canLead ?? false;

  if (candidates.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Everyone in the organization is already on this project.
      </p>
    );
  }

  return (
    <form
      className="space-y-3 rounded-xl border p-4"
      onSubmit={(event) => {
        event.preventDefault();
        setError(null);
        startTransition(async () => {
          const result = await addProjectMemberAction(projectId, userId, role);
          if (result.error) {
            setError(result.error);
          } else {
            setUserId("");
            setRole("stakeholder");
          }
        });
      }}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="min-w-0 flex-1 space-y-2">
          <Label htmlFor="add-person">Person</Label>
          <select
            id="add-person"
            className={selectClass}
            value={userId}
            required
            onChange={(event) => {
              setUserId(event.target.value);
              const next = candidates.find(
                (c) => c.userId === event.target.value,
              );
              if (!next?.canLead) {
                setRole("stakeholder");
              }
            }}
          >
            <option value="" disabled>
              Choose someone
            </option>
            {candidates.map((c) => (
              <option key={c.userId} value={c.userId}>
                {c.name} ({c.email})
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="add-role">Role</Label>
          <select
            id="add-role"
            className={`${selectClass} sm:w-auto`}
            value={role}
            onChange={(event) => setRole(event.target.value)}
          >
            <option value="stakeholder">Stakeholder</option>
            <option value="lead" disabled={!canLead}>
              Lead{selected && !canLead ? " (org admins and leads only)" : ""}
            </option>
          </select>
        </div>
        <Button
          type="submit"
          className="h-11 px-4"
          disabled={pending || !userId}
        >
          Add
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </form>
  );
}
