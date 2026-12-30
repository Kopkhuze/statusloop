"use server";

import { requireOrgAccess } from "@/lib/access";
import {
  countUnread,
  listNotifications,
  markAllRead,
  markRead,
  type NotificationItem,
} from "@/lib/notifications";

export async function loadNotificationsAction(): Promise<{
  items: NotificationItem[];
  unread: number;
}> {
  const access = await requireOrgAccess("/");
  const [items, unread] = await Promise.all([
    listNotifications(access),
    countUnread(access),
  ]);
  return { items, unread };
}

export async function markReadAction(
  notificationId: string,
): Promise<{ href: string | null; unread: number }> {
  const access = await requireOrgAccess("/");
  const href = await markRead(access, notificationId);
  return { href, unread: await countUnread(access) };
}

export async function markAllReadAction(): Promise<{ unread: number }> {
  const access = await requireOrgAccess("/");
  await markAllRead(access);
  return { unread: 0 };
}
