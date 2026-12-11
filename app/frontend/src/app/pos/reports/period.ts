import { REPORT_MAX_PERIOD_DAYS } from "@bar/contracts";
import type { ReportPeriod } from "@/lib/api/reports";
import { addDays } from "@/lib/utils/business-date";

export type PeriodPreset = "today" | "7" | "30" | "custom";

export const PERIOD_LABELS: Record<PeriodPreset, string> = {
  today: "วันนี้",
  "7": "7 วัน",
  "30": "30 วัน",
  custom: "กำหนดเอง",
};

const DAY_MS = 24 * 3600 * 1000;

export function periodDays({ from, to }: ReportPeriod): number {
  return (Date.parse(to) - Date.parse(from)) / DAY_MS + 1;
}

export function isValidPeriod(range: ReportPeriod): boolean {
  const days = periodDays(range);
  return days >= 1 && days <= REPORT_MAX_PERIOD_DAYS;
}

export function presetPeriod(preset: Exclude<PeriodPreset, "custom">, today: string): ReportPeriod {
  const days = preset === "today" ? 1 : Number(preset);
  return { from: addDays(today, 1 - days), to: today };
}

// Whole percent change vs the previous period; null when there is nothing to compare with (CD-05 §9).
export function deltaPercent(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}
