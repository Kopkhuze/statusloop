import { describe, expect, it } from "vitest";

import { hasRatings, toChartRows } from "./trend-labels";

const row = (monday: string, week: number, counts = [0, 0, 0]) => ({
  year: Number(monday.slice(0, 4)),
  week,
  monday,
  on_track: counts[0],
  at_risk: counts[1],
  off_track: counts[2],
});

describe("toChartRows", () => {
  it("keeps the counts and adds an axis label and tooltip title", () => {
    expect(toChartRows([row("2026-03-02", 10, [2, 1, 0])])).toEqual([
      {
        ...row("2026-03-02", 10, [2, 1, 0]),
        label: "2 Mar",
        title: "Week 10, 2026 (from 2 Mar)",
      },
    ]);
  });

  it("labels weeks that start in the previous calendar year", () => {
    const [chartRow] = toChartRows([{ ...row("2024-12-30", 1), year: 2025 }]);
    expect(chartRow.title).toBe("Week 1, 2025 (from 30 Dec)");
  });
});

describe("hasRatings", () => {
  it("is false when every week is empty, so the empty state shows", () => {
    expect(hasRatings([])).toBe(false);
    expect(hasRatings([row("2026-03-02", 10), row("2026-03-09", 11)])).toBe(
      false,
    );
  });

  it("is true once any week has a rating", () => {
    expect(
      hasRatings([row("2026-03-02", 10), row("2026-03-09", 11, [0, 0, 1])]),
    ).toBe(true);
  });
});
