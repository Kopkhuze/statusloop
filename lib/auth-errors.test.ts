import { describe, expect, it } from "vitest";

import { authErrorMessage } from "./auth-errors";

describe("authErrorMessage", () => {
  it("explains a wrong password", () => {
    expect(authErrorMessage({ code: "INVALID_EMAIL_OR_PASSWORD" })).toBe(
      "Wrong email or password.",
    );
  });

  it("explains a duplicate email", () => {
    for (const code of [
      "USER_ALREADY_EXISTS",
      "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL",
    ]) {
      expect(authErrorMessage({ code })).toMatch(/already exists/);
    }
  });

  it("falls back to the server's message, then a generic one", () => {
    expect(authErrorMessage({ code: "OTHER", message: "Rate limited" })).toBe(
      "Rate limited",
    );
    expect(authErrorMessage({})).toBe(
      "Something went wrong. Please try again.",
    );
  });
});
