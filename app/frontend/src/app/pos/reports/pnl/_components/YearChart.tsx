"use client";

import type { Pnl, PnlMonth } from "@bar/contracts";
import { Bar, BarChart, LabelList, Rectangle, ResponsiveContainer, XAxis, YAxis, type BarShapeProps } from "recharts";
import { formatShortDate } from "@/lib/utils/business-date";
import { formatMonthName } from "../_lib/months";
import { chartValue } from "../_lib/pnl-view";
import { buddhistYear } from "../_lib/period";

interface Point {
  month: string;
  value: number;
  label: string;
  running: boolean;
}

const TICK = { fill: "var(--text-faint)", fontSize: 11 };

/** The running month is outlined with a dashed edge (board bars). */
function MonthBar({ x, y, width, height, running }: Pick<BarShapeProps, "x" | "y" | "width" | "height"> & { running: boolean }) {
  return (
    <Rectangle
      data-testid="pnl-bar"
      x={x}
      y={y}
      width={width}
      height={height}
      radius={4}
      fill={running ? "var(--accent-soft)" : "var(--accent)"}
      stroke={running ? "var(--accent)" : "none"}
      strokeDasharray={running ? "4 3" : undefined}
    />
  );
}

// AC 2 · P-4 (CD-22 pnl·5): net profit of the year's 12 months.
export function YearChart({ pnl, months }: Readonly<{ pnl: Pnl; months: readonly PnlMonth[] }>) {
  // While the year runs, `previous.to` is today's month and day a year earlier.
  const today = pnl.partial ? pnl.previous.to.slice(5) : null;
  const points: Point[] = months.map((month) => ({
    month: formatMonthName(month.month),
    value: Number(month.netProfit),
    label: chartValue(month.netProfit),
    running: today !== null && month.month.slice(5) === today.slice(0, 2),
  }));
  const year = buddhistYear(pnl.from);
  const note = today === null ? year : `${year} · ${formatShortDate(pnl.previous.to)} (เส้นประ = ยังไม่สิ้นสุด)`;

  return (
    <section aria-label="กำไรสุทธิรายเดือน" className="flex min-w-0 flex-col gap-2 rounded-card border border-line-hairline bg-surface-card p-4">
      <h2 className="flex flex-wrap items-baseline gap-x-2 text-body-strong">
        กำไรสุทธิรายเดือน<small className="text-small font-normal text-text-faint">{note}</small>
      </h2>
      <div className="h-48 max-md:text-label">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={points} margin={{ top: 20, right: 0, bottom: 0, left: 0 }} barCategoryGap="16%">
            <XAxis dataKey="month" tick={TICK} tickLine={false} axisLine={false} interval={0} />
            <YAxis hide />
            <Bar dataKey="value" isAnimationActive={false} shape={(bar: BarShapeProps) => <MonthBar {...bar} running={points[bar.index]?.running === true} />}>
              <LabelList dataKey="label" position="top" fill="var(--text-muted)" fontSize={11} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
