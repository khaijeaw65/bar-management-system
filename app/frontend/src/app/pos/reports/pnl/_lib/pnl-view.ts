import type { Pnl, PnlFigures } from "@bar/contracts";
import { formatShortDate } from "@/lib/utils/business-date";
import { sumAmounts } from "./money";
import { formatMonth, formatMonthName } from "./months";
import { buddhistYear, formatDayLabel } from "./period";

// BRIEF-135 P-2 · P-10: what the P&L shows from the API's figures.

const baht = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

/** Cards carry no satang: "412000.00" → "฿412,000", a loss → "−฿1,000". */
export function thb0(amount: string): string {
  const value = Math.round(Number(amount));
  return `${value < 0 ? "−" : ""}฿${baht.format(Math.abs(value))}`;
}

export interface Delta {
  text: string;
  tone: "good" | "bad" | "flat";
}

/** The board's `dtxt`: from zero is "ใหม่"; a rising cost is bad news. */
export function delta(current: string, previous: string, cost = false): Delta {
  const before = Number(previous);
  if (before === 0) return { text: Number(current) === 0 ? "—" : "ใหม่", tone: "flat" };
  const percent = ((Number(current) - before) / Math.abs(before)) * 100;
  const up = percent >= 0;
  const text = `${up ? "+" : ""}${percent.toFixed(1)} %`;
  if (Math.abs(percent) < 0.05) return { text, tone: "flat" };
  return { text, tone: up === !cost ? "good" : "bad" };
}

/** The "หัก ต้นทุนขาย" group: every cost of the lines. */
export const costOfSales = (figures: PnlFigures) =>
  sumAmounts([figures.costSold, figures.comps, figures.waste, figures.loss]);

export function grossMargin({ grossProfit, revenue }: PnlFigures): string {
  return Number(revenue) === 0 ? "—" : `${((Number(grossProfit) / Number(revenue)) * 100).toFixed(1)} % ของรายได้`;
}

export function isEmpty({ revenue, expenses, otherIncome, buckets }: PnlFigures): boolean {
  const amounts = [revenue, expenses.total, otherIncome.total];
  return amounts.every((amount) => Number(amount) === 0) && Object.values(buckets).every((lines) => lines === 0);
}

/** The year chart's bar label: "61500.00" → "61.5k". */
export const chartValue = (amount: string) => `${(Number(amount) / 1000).toFixed(1)}k`;

/** The day's figure is gross profit: monthly costs are not prorated. */
export function headline(figures: PnlFigures): string {
  return figures.netProfit ?? figures.grossProfit;
}

/** The previous span as the hero names it: "ต.ค." · "พ.ย. 1–10" · "พ. 2 ธ.ค." · "2568". */
export function spanText({ period, partial, previous }: Pnl): string {
  if (period === "day") return formatDayLabel(previous.from);
  if (period === "year") return buddhistYear(previous.from);
  const name = formatMonthName(previous.from.slice(0, 7));
  return partial ? `${name} 1–${Number(previous.to.slice(8))}` : name;
}

export function heroLabel({ period, partial, from, previous }: Pnl, time: string): string {
  if (period === "day") return `กำไรขั้นต้น · ${partial ? `วันนี้ถึง ${time}` : formatDayLabel(from)}`;
  if (period === "year") return `กำไรสุทธิ · ${partial ? `ปีนี้ถึง ${formatShortDate(previous.to)}` : buddhistYear(from)}`;
  const month = from.slice(0, 7);
  return `กำไรสุทธิ · ${partial ? `${formatMonthName(month)} ถึงวันนี้` : formatMonth(month)}`;
}

/** The statement's two column headers (board `monthA` / `monthB`). */
export function columnLabels({ period, partial, from, previous }: Pnl, time: string): { now: string; before: string } {
  if (period === "day") {
    const until = partial ? ` (ถึง ${time})` : "";
    return { now: `${formatDayLabel(from)}${until}`, before: `${formatDayLabel(previous.from)}${until}` };
  }
  if (period === "year") {
    const [now, before] = [buddhistYear(from), buddhistYear(previous.from)];
    if (!partial) return { now, before };
    const day = formatShortDate(previous.to);
    return { now: `${now} (ถึง ${day})`, before: `${before} (1 ม.ค.–${day})` };
  }
  const [now, before] = [from.slice(0, 7), previous.from.slice(0, 7)];
  if (!partial) return { now: formatMonth(now), before: formatMonth(before) };
  return { now: `${formatMonth(now)} (ถึงวันนี้)`, before: `${formatMonthName(before)} (1–${Number(previous.to.slice(8))})` };
}

/** P-10: the note of a running period; null once it has ended. */
export function partialNote({ period, partial, previous }: Pnl, time: string): string | null {
  if (!partial) return null;
  if (period === "day") return `วันนี้ยังไม่สิ้นสุด · เทียบกับ ${formatDayLabel(previous.from)} ถึง ${time}`;
  if (period === "year") {
    return `ปีนี้ยังไม่สิ้นสุด · เทียบกับ 1 ม.ค.–${formatShortDate(previous.to)} ${buddhistYear(previous.from)}`;
  }
  const name = formatMonthName(previous.from.slice(0, 7));
  return `เดือนนี้ยังไม่สิ้นสุด · เทียบกับ ${name} วันที่ 1–${Number(previous.to.slice(8))} (ช่วงเดียวกัน)`;
}
