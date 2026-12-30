import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { NotificationBell } from "./notification-bell";
import { TopBar } from "./top-bar";
import { UserMenu } from "./user-menu";

vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));

// The real menu reads the session; render a stand-in instead.
vi.mock("./current-user-menu", () => ({
  CurrentUserMenu: () => createElement("div", { id: "current-user-menu" }),
}));
vi.mock("./current-org-switcher", () => ({
  CurrentOrgSwitcher: () =>
    createElement("div", { id: "current-org-switcher" }),
}));
vi.mock("./current-notification-bell", () => ({
  CurrentNotificationBell: () =>
    createElement("div", { id: "current-notification-bell" }),
}));
// The bell's server actions read the session too.
vi.mock("@/app/notifications/actions", () => ({}));

const render = <P extends object>(
  component: (props: P) => React.ReactNode,
  props = {} as P,
) => renderToStaticMarkup(createElement(component, props));

// size-11 is 2.75rem, i.e. 44px.
const tapTarget = /class="[^"]*\bsize-11\b/;

describe("top bar", () => {
  it("links the app name home", () => {
    expect(render(TopBar)).toMatch(/<a[^>]*href="\/"[^>]*>Statusloop<\/a>/);
  });

  it("shows the organization switcher", () => {
    expect(render(TopBar)).toMatch(
      /data-slot="org-switcher"[^>]*><div id="current-org-switcher"/,
    );
  });

  it("shows the bell and the signed-in user's menu", () => {
    const html = render(TopBar);
    expect(html).toContain('id="current-notification-bell"');
    expect(html).toContain('id="current-user-menu"');
  });
});

describe("top bar buttons", () => {
  it("give the bell a 44px tap target", () => {
    const html = render(NotificationBell, { initialUnread: 0 });
    expect(html).toMatch(tapTarget);
    expect(html).toContain('aria-label="Notifications"');
  });

  it("show the unread count on the bell", () => {
    const html = render(NotificationBell, { initialUnread: 3 });
    expect(html).toContain('aria-label="Notifications, 3 unread"');
    expect(html).toContain(">3</span>");
    expect(render(NotificationBell, { initialUnread: 120 })).toContain(
      ">99+</span>",
    );
  });

  it("give the user menu a 44px tap target and the user's name", () => {
    const html = render(UserMenu, { name: "Ada Lovelace" });
    expect(html).toMatch(tapTarget);
    expect(html).toContain('aria-label="User menu for Ada Lovelace"');
  });
});
