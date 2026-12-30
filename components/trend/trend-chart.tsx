"use client";

import { useEffect, useRef } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from "recharts";

import { ratingLabels, ratingNames, type Rating } from "@/lib/ratings";
import type { ChartRow } from "@/lib/trend-labels";

const colors: Record<Rating, string> = {
  on_track: "var(--rating-on-track)",
  at_risk: "var(--rating-at-risk)",
  off_track: "var(--rating-off-track)",
};

// Each week gets at least this much room; with many weeks the chart scrolls
// inside its box rather than the page, starting at the most recent weeks.
const minWeekWidth = 44;
const height = 260;

export function TrendChart({ rows }: { rows: ChartRow[] }) {
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = scroller.current;
    if (element) {
      element.scrollLeft = element.scrollWidth;
    }
  }, [rows.length]);

  return (
    <div
      ref={scroller}
      className="overflow-x-auto"
      role="img"
      aria-label={`Stacked bar chart of weekly ratings over ${rows.length} weeks. Exact counts are in the table below.`}
    >
      <div style={{ minWidth: rows.length * minWeekWidth + 60 }}>
        <BarChart
          responsive
          data={rows}
          style={{ width: "100%", height }}
          margin={{ top: 8, right: 8, bottom: 0, left: -24 }}
        >
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis
            dataKey="label"
            tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
            tickLine={false}
            axisLine={{ stroke: "var(--border)" }}
            interval="preserveStartEnd"
          />
          <YAxis
            allowDecimals={false}
            tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            cursor={{ fill: "var(--muted)", opacity: 0.6 }}
            content={(props) => <ChartTooltip {...props} />}
          />
          <Legend
            verticalAlign="top"
            align="left"
            iconType="circle"
            // Keep On track, At risk, Off track in order rather than A–Z.
            itemSorter={null}
            wrapperStyle={{ paddingBottom: 8, paddingLeft: 24, fontSize: 13 }}
            formatter={(value) => (
              <span style={{ color: "var(--foreground)" }}>{value}</span>
            )}
          />
          {ratingNames.map((rating) => (
            <Bar
              key={rating}
              dataKey={rating}
              name={ratingLabels[rating]}
              stackId="ratings"
              fill={colors[rating]}
              maxBarSize={40}
            />
          ))}
        </BarChart>
      </div>
    </div>
  );
}

function ChartTooltip({ active, payload }: TooltipContentProps) {
  const row = payload?.[0]?.payload as ChartRow | undefined;
  if (!active || !row) {
    return null;
  }
  return (
    <div className="rounded-lg border bg-popover px-3 py-2 text-sm text-popover-foreground shadow-md">
      <p className="mb-1 font-medium">{row.title}</p>
      <ul className="space-y-0.5">
        {ratingNames.map((rating) => (
          <li key={rating} className="flex items-center gap-2">
            <span
              aria-hidden
              className="size-2 rounded-full"
              style={{ background: colors[rating] }}
            />
            {ratingLabels[rating]}
            <span className="ml-auto pl-3 font-semibold tabular-nums">
              {row[rating]}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
