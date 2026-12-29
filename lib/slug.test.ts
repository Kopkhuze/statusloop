import { describe, expect, it } from "vitest";

import { maxSlugLength, slugify, slugPattern } from "./slug";

describe("slugify", () => {
  it("lowercases and joins words with hyphens", () => {
    expect(slugify("Acme Widgets Ltd")).toBe("acme-widgets-ltd");
  });

  it("drops accents and punctuation", () => {
    expect(slugify("  Café & Crème, Inc.  ")).toBe("cafe-creme-inc");
  });

  it("keeps the result within the maximum length without a trailing hyphen", () => {
    const slug = slugify("word ".repeat(30));
    expect(slug.length).toBeLessThanOrEqual(maxSlugLength);
    expect(slug).toMatch(slugPattern);
  });

  it("returns an empty string when nothing usable is left", () => {
    expect(slugify("!!!")).toBe("");
  });
});
