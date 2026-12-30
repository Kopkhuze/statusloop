"use client";

import { useActionState, useState, useTransition } from "react";

import {
  cancelProjectInvitationAction,
  inviteToProjectAction,
  type InviteToProjectState,
} from "@/app/projects/[id]/actions";
import { CopyLinkButton } from "@/components/members/copy-link-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type PendingInvite = {
  id: string;
  email: string;
  expiry: string;
  expired: boolean;
};

export function InviteToProject({
  projectId,
  pending,
}: {
  projectId: string;
  pending: PendingInvite[];
}) {
  const [state, action, submitting] = useActionState<
    InviteToProjectState,
    FormData
  >(inviteToProjectAction.bind(null, projectId), null);

  return (
    <div className="space-y-3">
      <form action={action} className="space-y-3 rounded-xl border p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1 space-y-2">
            <Label htmlFor="project-invite-email">Email</Label>
            <Input
              id="project-invite-email"
              name="email"
              type="email"
              autoComplete="off"
              className="h-11"
              required
              defaultValue={state?.email}
              key={state?.invitationId ?? String(state?.added)}
            />
          </div>
          <Button type="submit" className="h-11 px-4" disabled={submitting}>
            Invite as stakeholder
          </Button>
        </div>
        {state?.error && (
          <p role="alert" className="text-sm text-destructive">
            {state.error}
          </p>
        )}
        {state?.added && (
          <p role="status" className="text-sm">
            They&apos;re already in the organization, so they&apos;ve been added
            to the project.
          </p>
        )}
        {state?.invitationId && (
          <div
            role="status"
            className="flex flex-col gap-3 rounded-lg bg-muted p-3 sm:flex-row sm:items-center"
          >
            <p className="flex-1 text-sm">
              Invitation created. Copy the link and send it to them yourself;
              the app doesn&apos;t send email.
            </p>
            <CopyLinkButton invitationId={state.invitationId} />
          </div>
        )}
      </form>
      {pending.length > 0 && (
        <ul
          className="divide-y rounded-xl border"
          aria-label="Pending invitations"
        >
          {pending.map((invite) => (
            <PendingRow key={invite.id} projectId={projectId} invite={invite} />
          ))}
        </ul>
      )}
    </div>
  );
}

function PendingRow({
  projectId,
  invite,
}: {
  projectId: string;
  invite: PendingInvite;
}) {
  const [error, setError] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();

  return (
    <li className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <p className="font-medium break-all">{invite.email}</p>
        <p className="text-sm text-muted-foreground">
          Invited ·{" "}
          {invite.expired ? (
            <span className="text-destructive">Expired {invite.expiry}</span>
          ) : (
            <>Expires {invite.expiry}</>
          )}
        </p>
        {error && (
          <p role="alert" className="mt-1 text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
      <div className="flex gap-2">
        {!invite.expired && <CopyLinkButton invitationId={invite.id} />}
        <Button
          variant="outline"
          className="h-11 px-4"
          disabled={busy}
          onClick={() =>
            startTransition(async () => {
              const result = await cancelProjectInvitationAction(
                projectId,
                invite.id,
              );
              setError(result.error ?? null);
            })
          }
        >
          {invite.expired ? "Remove" : "Cancel"}
        </Button>
      </div>
    </li>
  );
}
