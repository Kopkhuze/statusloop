import { describe, expect, it } from "vitest";

import { groupByWeek, isoWeek } from "./trend";

const at = (iso: string) => new Date(iso);

describe("isoWeek", () => {
  it.each([
    // A Sunday ends its week; the Monday after starts the next.
    ["2026-03-08T23:59:59Z", 2026, 10, "2026-03-02"],
    ["2026-03-09T00:00:00Z", 2026, 11, "2026-03-09"],
    // 2020 has 53 weeks; 1-3 January 2021 still belong to it.
    ["2020-12-31T12:00:00Z", 2020, 53, "2020-12-28"],
    ["2021-01-03T23:00:00Z", 2020, 53, "2020-12-28"],
    ["2021-01-04T00:00:00Z", 2021, 1, "2021-01-04"],
    // 2024 ends inside 2025's week 1.
    ["2024-12-29T10:00:00Z", 2024, 52, "2024-12-23"],
    ["2024-12-30T10:00:00Z", 2025, 1, "2024-12-30"],
    // 2026 has 53 weeks.
    ["2026-12-27T10:00:00Z", 2026, 52, "2026-12-21"],
    ["2026-12-28T10:00:00Z", 2026, 53, "2026-12-28"],
    ["2027-01-03T10:00:00Z", 2026, 53, "2026-12-28"],
    ["2027-01-04T10:00:00Z", 2027, 1, "2027-01-04"],
  ])("puts %s in %i week %i (Monday %s)", (when, year, week, monday) => {
    expect(isoWeek(at(when))).toEqual({ year, week, monday });
  });

  it("uses UTC, not the server's time zone", () => {
    // 23:30 on Sunday in UTC is Monday morning further east.
    expect(isoWeek(at("2026-03-08T23:30:00-00:00")).week).toBe(10);
    expect(isoWeek(at("2026-03-09T01:30:00+03:00")).week).toBe(10);
  });
});

describe("groupByWeek", () => {
  it("counts several updates in the same week together", () => {
    const rows = groupByWeek(
      [
        { id: "a", publishedAt: at("2026-03-02T09:00:00Z") },
        { id: "b", publishedAt: at("2026-03-06T09:00:00Z") },
      ],
      [
        { updateId: "a", rating: "on_track" },
        { updateId: "b", rating: "on_track" },
        { updateId: "b", rating: "off_track" },
      ],
    );
    expect(rows).toEqual([
      {
        year: 2026,
        week: 10,
        monday: "2026-03-02",
        on_track: 2,
        at_risk: 0,
        off_track: 1,
      },
    ]);
  });

  it("puts Sunday's and Monday's updates in different weeks", () => {
    const rows = groupByWeek(
      [
        { id: "sun", publishedAt: at("2026-03-08T22:00:00Z") },
        { id: "mon", publishedAt: at("2026-03-09T06:00:00Z") },
      ],
      [
        { updateId: "sun", rating: "at_risk" },
        { updateId: "mon", rating: "on_track" },
      ],
    );
    expect(rows.map((r) => [r.week, r.at_risk, r.on_track])).toEqual([
      [10, 1, 0],
      [11, 0, 1],
    ]);
  });

  it("keeps a week with updates but no responses", () => {
    const rows = groupByWeek(
      [{ id: "a", publishedAt: at("2026-03-02T09:00:00Z") }],
      [],
    );
    expect(rows).toEqual([
      {
        year: 2026,
        week: 10,
        monday: "2026-03-02",
        on_track: 0,
        at_risk: 0,
        off_track: 0,
      },
    ]);
  });

  it("fills weeks without updates between the first and last with zeros", () => {
    const rows = groupByWeek(
      [
        { id: "a", publishedAt: at("2026-12-21T09:00:00Z") },
        { id: "b", publishedAt: at("2027-01-05T09:00:00Z") },
      ],
      [
        { updateId: "a", rating: "on_track" },
        { updateId: "b", rating: "off_track" },
      ],
    );
    expect(rows.map((r) => [r.year, r.week, r.on_track, r.off_track])).toEqual([
      [2026, 52, 1, 0],
      [2026, 53, 0, 0],
      [2027, 1, 0, 1],
    ]);
  });

  it("returns nothing without updates", () => {
    expect(groupByWeek([], [])).toEqual([]);
  });
});
