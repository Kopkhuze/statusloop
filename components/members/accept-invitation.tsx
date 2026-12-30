"use client";

import { useState, useTransition } from "react";

import { acceptInvitationAction } from "@/app/invite/[id]/actions";
import { Button } from "@/components/ui/button";

export function AcceptInvitation({ invitationId }: { invitationId: string }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <div className="space-y-3">
      <Button
        className="h-11 w-full"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await acceptInvitationAction(invitationId);
            if (result?.error) {
              setError(result.error);
            }
          })
        }
      >
        Accept invitation
      </Button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
