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

const roleLabels: Record<OrgRole, string> = {
  admin: "Admin",
  lead: "Lead",
  stakeholder: "Stakeholder",
};

export function OrgSwitcher({
  memberships,
  activeOrganizationId,
}: {
  memberships: Membership[];
  activeOrganizationId: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const active = memberships.find(
    (membership) => membership.organizationId === activeOrganizationId,
  );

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
        aria-label={`Organization: ${active?.name ?? "none"}. Switch organization`}
        disabled={pending}
      >
        <span className="truncate">{active?.name ?? "Organizations"}</span>
        <ChevronsUpDownIcon className="text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="w-64 max-w-[calc(100vw-2rem)]"
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel>Organizations</DropdownMenuLabel>
          {memberships.map((membership) => {
            const isActive = membership.organizationId === activeOrganizationId;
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
