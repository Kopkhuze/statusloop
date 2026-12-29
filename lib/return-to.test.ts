import { describe, expect, it } from "vitest";

import { continueUrl, loginUrl, safeReturnTo } from "./return-to";

describe("safeReturnTo", () => {
  it("keeps same-site paths", () => {
    expect(safeReturnTo("/projects/1?tab=updates")).toBe(
      "/projects/1?tab=updates",
    );
  });

  it("sends anything else home", () => {
    for (const value of [
      null,
      undefined,
      "",
      "https://evil.example",
      "//evil.example",
      "/\\evil.example",
    ]) {
      expect(safeReturnTo(value)).toBe("/");
    }
  });
});

describe("loginUrl", () => {
  it("carries the page to come back to", () => {
    expect(loginUrl("/projects/1")).toBe("/login?next=%2Fprojects%2F1");
  });

  it("leaves out the home page", () => {
    expect(loginUrl("/")).toBe("/login");
  });
});

describe("continueUrl", () => {
  it("carries the page to come back to", () => {
    expect(continueUrl("/projects/1")).toBe(
      "/onboarding/continue?next=%2Fprojects%2F1",
    );
    expect(continueUrl("/")).toBe("/onboarding/continue");
  });
});
