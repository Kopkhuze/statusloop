import Link from "next/link";
import { Suspense } from "react";

import { CurrentOrgSwitcher } from "./current-org-switcher";
import { CurrentUserMenu } from "./current-user-menu";
import { CurrentNotificationBell } from "./current-notification-bell";

export function TopBar() {
  return (
    <header className="sticky top-0 z-10 border-b bg-background">
      <div className="mx-auto flex h-14 w-full max-w-5xl items-center gap-2 px-4 sm:px-6">
        <Link
          href="/"
          className="flex min-h-11 items-center rounded-lg font-heading text-lg font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          Statusloop
        </Link>
        <div data-slot="org-switcher" className="flex min-w-0 flex-1">
          <Suspense>
            <CurrentOrgSwitcher />
          </Suspense>
        </div>
        <Suspense fallback={<div className="size-11" />}>
          <CurrentNotificationBell />
        </Suspense>
        <Suspense fallback={<div className="size-11" />}>
          <CurrentUserMenu />
        </Suspense>
      </div>
    </header>
  );
}
