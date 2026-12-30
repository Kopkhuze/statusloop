"use client";

import { useActionState } from "react";

import {
  createInvitationAction,
  type CreateInvitationState,
} from "@/app/settings/members/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { CopyLinkButton } from "./copy-link-button";

export function InviteForm() {
  const [state, action, pending] = useActionState<
    CreateInvitationState,
    FormData
  >(createInvitationAction, null);

  return (
    <form action={action} className="space-y-4 rounded-xl border p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="min-w-0 flex-1 space-y-2">
          <Label htmlFor="invite-email">Email</Label>
          <Input
            id="invite-email"
            name="email"
            type="email"
            autoComplete="off"
            className="h-11"
            required
            defaultValue={state?.email}
            key={state?.invitationId}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="invite-role">Role</Label>
          <select
            id="invite-role"
            name="role"
            className="h-11 w-full rounded-lg border border-input bg-background px-3 text-sm sm:w-auto"
            defaultValue={state?.role ?? "stakeholder"}
          >
            <option value="stakeholder">Stakeholder</option>
            <option value="lead">Lead</option>
            <option value="admin">Admin</option>
          </select>
        </div>
        <Button type="submit" className="h-11 px-4" disabled={pending}>
          Create invite link
        </Button>
      </div>
      {state?.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      {state?.invitationId && (
        <div
          role="status"
          className="flex flex-col gap-3 rounded-lg bg-muted p-3 sm:flex-row sm:items-center"
        >
          <p className="flex-1 text-sm">
            Invitation created. Copy the link and send it to them yourself; the
            app doesn&apos;t send email.
          </p>
          <CopyLinkButton invitationId={state.invitationId} />
        </div>
      )}
    </form>
  );
}
