"use client";

import { useEffect, useSyncExternalStore } from "react";

// One poll of /api/notifications shared by the bell and the organization
// switcher. It runs every 45 seconds while the tab is visible.

/** How often the browser checks for new notifications. */
export const pollIntervalMs = 45_000;

// Each value is undefined until a check (or the bell) has set it; until then
// components show what the server rendered.
let unread: number | undefined;
let otherOrgs: Record<string, number> | undefined;
const listeners = new Set<() => void>();
let subscribers = 0;
let timer: ReturnType<typeof setInterval> | undefined;

const notify = () => listeners.forEach((listener) => listener());

/** Sets the active organization's unread count, e.g. after marking read. */
export function setUnread(count: number) {
  unread = count;
  notify();
}

async function check() {
  try {
    const res = await fetch("/api/notifications", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      unread = data.unread;
      otherOrgs = data.otherOrgs;
      notify();
    }
  } catch {
    // Offline for a moment; the next check tries again.
  }
}

function startPolling() {
  clearInterval(timer);
  timer = setInterval(check, pollIntervalMs);
}

function onVisibility() {
  if (document.hidden) {
    clearInterval(timer);
  } else {
    check();
    startPolling();
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function usePolling() {
  useEffect(() => {
    subscribers += 1;
    if (subscribers === 1) {
      startPolling();
      document.addEventListener("visibilitychange", onVisibility);
    }
    return () => {
      subscribers -= 1;
      if (subscribers === 0) {
        clearInterval(timer);
        document.removeEventListener("visibilitychange", onVisibility);
      }
    };
  }, []);
}

/** Unread in the active organization; `initial` until the first check. */
export function useUnreadCount(initial: number): number {
  usePolling();
  return useSyncExternalStore(
    subscribe,
    () => unread ?? initial,
    () => initial,
  );
}

/** Unread in each other organization, by ID; `initial` until the first check. */
export function useOtherOrgUnread(
  initial: Record<string, number>,
): Record<string, number> {
  usePolling();
  return useSyncExternalStore(
    subscribe,
    () => otherOrgs ?? initial,
    () => initial,
  );
}
