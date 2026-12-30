"use client";

import { useState, useTransition } from "react";

import { cancelInvitationAction } from "@/app/settings/members/actions";
import { Button } from "@/components/ui/button";

import { CopyLinkButton } from "./copy-link-button";

export function PendingInvitationRow({
  id,
  email,
  roleLabel,
  expiry,
  expired,
}: {
  id: string;
  email: string;
  roleLabel: string;
  expiry: string;
  expired: boolean;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <li className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <p className="font-medium break-all">{email}</p>
        <p className="text-sm text-muted-foreground">
          {roleLabel} ·{" "}
          {expired ? (
            <span className="text-destructive">Expired {expiry}</span>
          ) : (
            <>Expires {expiry}</>
          )}
        </p>
        {error && (
          <p role="alert" className="mt-1 text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
      <div className="flex gap-2">
        {!expired && <CopyLinkButton invitationId={id} />}
        <Button
          variant="outline"
          className="h-11 px-4"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const result = await cancelInvitationAction(id);
              setError(result.error ?? null);
            })
          }
        >
          {expired ? "Remove" : "Cancel"}
        </Button>
      </div>
    </li>
  );
}
