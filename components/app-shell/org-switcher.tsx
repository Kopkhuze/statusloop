"use client";

import { CheckIcon, ChevronsUpDownIcon, PlusIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { switchOrganizationAction } from "@/app/organizations/actions";
import { buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { Membership } from "@/lib/memberships";
import type { OrgRole } from "@/lib/org-roles";
import { cn } from "@/lib/utils";

import { useOtherOrgUnread } from "./notification-summary";

const roleLabels: Record<OrgRole, string> = {
  admin: "Admin",
  lead: "Lead",
  stakeholder: "Stakeholder",
};

export function OrgSwitcher({
  memberships,
  activeOrganizationId,
  initialOtherUnread = {},
}: {
  memberships: Membership[];
  activeOrganizationId: string;
  /** Unread notifications in each other organization, by ID. */
  initialOtherUnread?: Record<string, number>;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  // Kept up to date by the same 45-second check as the bell.
  const otherUnread = useOtherOrgUnread(initialOtherUnread);
  const active = memberships.find(
    (membership) => membership.organizationId === activeOrganizationId,
  );
  // The active organization's count is on the bell, not here.
  const unreadIn = (organizationId: string) =>
    organizationId === activeOrganizationId
      ? 0
      : (otherUnread[organizationId] ?? 0);
  const anyElsewhere = memberships.some((m) => unreadIn(m.organizationId) > 0);

  function switchTo(organizationId: string) {
    if (organizationId === activeOrganizationId) {
      return;
    }
    startTransition(async () => {
      const result = await switchOrganizationAction(organizationId);
      if (result?.error) {
        // Their memberships changed since the page loaded.
        window.alert(result.error);
        router.refresh();
      }
    });
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          buttonVariants({ variant: "ghost" }),
          "h-11 max-w-full min-w-0 justify-between gap-1 px-2",
        )}
        aria-label={`Organization: ${active?.name ?? "none"}. Switch organization${
          anyElsewhere ? ". Other organizations have unread notifications" : ""
        }`}
        disabled={pending}
      >
        <span className="truncate">{active?.name ?? "Organizations"}</span>
        <span className="relative flex shrink-0">
          <ChevronsUpDownIcon className="text-muted-foreground" />
          {anyElsewhere && (
            <span
              aria-hidden
              data-slot="other-org-unread-dot"
              className="absolute -top-1 -right-1 size-2 rounded-full bg-destructive"
            />
          )}
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="w-64 max-w-[calc(100vw-2rem)]"
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel>Organizations</DropdownMenuLabel>
          {memberships.map((membership) => {
            const isActive = membership.organizationId === activeOrganizationId;
            const unread = unreadIn(membership.organizationId);
            return (
              <DropdownMenuItem
                key={membership.organizationId}
                className="min-h-11"
                onClick={() => switchTo(membership.organizationId)}
                aria-current={isActive || undefined}
              >
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate">{membership.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {roleLabels[membership.role]}
                  </span>
                </span>
                {unread > 0 && (
                  <span
                    className="rounded-full bg-destructive px-1.5 py-0.5 text-[0.65rem] leading-none font-semibold text-white"
                    aria-label={`${unread} unread`}
                  >
                    {unread > 99 ? "99+" : unread}
                  </span>
                )}
                {isActive && <CheckIcon aria-label="Active" />}
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          className="min-h-11"
          onClick={() => router.push("/organizations/new")}
        >
          <PlusIcon />
          Create organization
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
