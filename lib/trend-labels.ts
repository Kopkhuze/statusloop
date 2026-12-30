import type { TrendRow } from "@/lib/trend";

// Labels for the trend chart. Kept apart from lib/trend.ts, which reads the
// database, so the chart can use them in the browser.

const shortDate = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

export type ChartRow = TrendRow & {
  /** The week's Monday, e.g. "2 Mar", for the x-axis. */
  label: string;
  /** e.g. "Week 10, 2026 (from 2 Mar)", for the tooltip. */
  title: string;
};

export function toChartRows(rows: TrendRow[]): ChartRow[] {
  return rows.map((row) => {
    const label = shortDate.format(new Date(`${row.monday}T00:00:00Z`));
    return {
      ...row,
      label,
      title: `Week ${row.week}, ${row.year} (from ${label})`,
    };
  });
}

/** Whether there's at least one rating to chart. */
export const hasRatings = (rows: TrendRow[]) =>
  rows.some((row) => row.on_track + row.at_risk + row.off_track > 0);
