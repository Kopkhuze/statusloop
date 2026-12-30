"use client";

import { BellIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

import {
  loadNotificationsAction,
  markAllReadAction,
  markReadAction,
} from "@/app/notifications/actions";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { NotificationItem } from "@/lib/notifications";
import { cn } from "@/lib/utils";

/** How often the browser checks for new notifications. */
export const pollIntervalMs = 45_000;

const timeFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

export const describeNotification = (item: NotificationItem) =>
  item.type === "update_posted"
    ? `${item.actorName} posted an update on ${item.projectName}`
    : `${item.actorName} responded to an update on ${item.projectName}`;

export function NotificationBell({ initialUnread }: { initialUnread: number }) {
  const router = useRouter();
  const [unread, setUnread] = useState(initialUnread);
  const [items, setItems] = useState<NotificationItem[] | null>(null);
  const [pending, startTransition] = useTransition();

  // Check the count every 45 seconds while the tab is visible, and straight
  // away when it becomes visible again.
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    const check = async () => {
      try {
        const res = await fetch("/api/notifications", { cache: "no-store" });
        if (res.ok) {
          setUnread((await res.json()).unread);
        }
      } catch {
        // Offline for a moment; the next check tries again.
      }
    };
    const start = () => {
      clearInterval(timer);
      timer = setInterval(check, pollIntervalMs);
    };
    const onVisibility = () => {
      if (document.hidden) {
        clearInterval(timer);
      } else {
        check();
        start();
      }
    };
    start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  const label =
    unread > 0 ? `Notifications, ${unread} unread` : "Notifications";

  return (
    <DropdownMenu
      onOpenChange={(open) => {
        if (open) {
          startTransition(async () => {
            const result = await loadNotificationsAction();
            setItems(result.items);
            setUnread(result.unread);
          });
        }
      }}
    >
      <DropdownMenuTrigger
        className={cn(
          buttonVariants({ variant: "ghost", size: "icon" }),
          "relative size-11",
        )}
        aria-label={label}
      >
        <BellIcon className="size-5" />
        {unread > 0 && (
          <span
            aria-hidden
            className="absolute top-1.5 right-1.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-destructive px-1 text-[0.65rem] leading-none font-semibold text-white"
          >
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-80 max-w-[calc(100vw-2rem)]"
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel>Notifications</DropdownMenuLabel>
          {items === null ? (
            <p className="px-2 py-3 text-sm text-muted-foreground">Loading…</p>
          ) : items.length === 0 ? (
            <p className="px-2 py-3 text-sm text-muted-foreground">
              Nothing yet. New updates and responses show up here.
            </p>
          ) : (
            items.map((item) => (
              <DropdownMenuItem
                key={item.id}
                className="min-h-11 items-start gap-2 py-2"
                onClick={() =>
                  startTransition(async () => {
                    const result = await markReadAction(item.id);
                    setUnread(result.unread);
                    if (result.href) {
                      router.push(result.href);
                    }
                  })
                }
              >
                <span
                  aria-hidden
                  className={cn(
                    "mt-1.5 size-2 shrink-0 rounded-full",
                    item.read ? "bg-transparent" : "bg-primary",
                  )}
                />
                <span className="flex min-w-0 flex-col">
                  <span
                    className={cn(
                      "text-sm break-words",
                      !item.read && "font-medium",
                    )}
                  >
                    {describeNotification(item)}
                    {!item.read && <span className="sr-only"> (unread)</span>}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {timeFormat.format(item.createdAt)}
                  </span>
                </span>
              </DropdownMenuItem>
            ))
          )}
        </DropdownMenuGroup>
        {unread > 0 && (
          <>
            <DropdownMenuSeparator />
            <div className="p-1">
              <Button
                variant="ghost"
                className="h-11 w-full"
                disabled={pending}
                onClick={() =>
                  startTransition(async () => {
                    const result = await markAllReadAction();
                    setUnread(result.unread);
                    setItems(
                      (current) =>
                        current?.map((item) => ({ ...item, read: true })) ??
                        null,
                    );
                  })
                }
              >
                Mark all as read
              </Button>
            </div>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
