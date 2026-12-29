import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { NotificationBell } from "./notification-bell";
import { TopBar } from "./top-bar";
import { UserMenu } from "./user-menu";

const render = (component: () => React.ReactNode) =>
  renderToStaticMarkup(createElement(component));

// size-11 is 2.75rem, i.e. 44px.
const tapTarget = /class="[^"]*\bsize-11\b/;

describe("top bar", () => {
  it("links the app name home", () => {
    expect(render(TopBar)).toMatch(/<a[^>]*href="\/"[^>]*>Statusloop<\/a>/);
  });

  it("keeps a slot for the organization switcher", () => {
    expect(render(TopBar)).toContain('data-slot="org-switcher"');
  });

  it("shows the bell and user menu", () => {
    const html = render(TopBar);
    expect(html).toContain(render(NotificationBell));
    expect(html).toContain('aria-label="User menu"');
  });
});

describe("top bar buttons", () => {
  it("give the bell a 44px tap target", () => {
    expect(render(NotificationBell)).toMatch(tapTarget);
    expect(render(NotificationBell)).toContain('aria-label="Notifications"');
  });

  it("give the user menu a 44px tap target", () => {
    expect(render(UserMenu)).toMatch(tapTarget);
  });
});
