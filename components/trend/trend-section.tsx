import { ratingLabels, ratingNames } from "@/lib/ratings";
import type { TrendRow } from "@/lib/trend";
import { hasRatings, toChartRows } from "@/lib/trend-labels";

import { TrendChart } from "./trend-chart";

export function TrendSection({ rows }: { rows: TrendRow[] }) {
  const chartRows = toChartRows(rows);
  return (
    <section aria-labelledby="trend-heading" className="space-y-3">
      <h2 id="trend-heading" className="font-heading text-lg font-semibold">
        Ratings by week
      </h2>
      {!hasRatings(rows) ? (
        <p className="rounded-xl border border-dashed px-4 py-6 text-center text-muted-foreground">
          No ratings yet. The chart fills in as stakeholders respond to updates.
        </p>
      ) : (
        <div className="space-y-2 rounded-xl border p-3">
          <TrendChart rows={chartRows} />
          <details className="text-sm">
            <summary className="flex min-h-11 cursor-pointer items-center text-muted-foreground">
              Show as a table
            </summary>
            <div className="overflow-x-auto">
              <table className="w-full text-left tabular-nums">
                <thead className="text-muted-foreground">
                  <tr>
                    <th className="py-1 pr-3 font-medium">Week</th>
                    {ratingNames.map((rating) => (
                      <th key={rating} className="py-1 pr-3 font-medium">
                        {ratingLabels[rating]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {[...chartRows].reverse().map((row) => (
                    <tr key={row.monday} className="border-t">
                      <td className="py-1 pr-3">{row.title}</td>
                      {ratingNames.map((rating) => (
                        <td key={rating} className="py-1 pr-3">
                          {row[rating]}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </div>
      )}
    </section>
  );
}
