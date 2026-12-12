import { STOCK_LOSS_MAX_PERIOD_DAYS, type StockLossQuery } from "@bar/contracts";
import type { Route } from "next";
import { addDays, formatDateRange } from "@/lib/utils/business-date";

// BRIEF-106 P-6: the period lives in the URL, ?period=7d|month|custom&from&to&flagged=1.
export type PeriodKind = "7d" | "month" | "custom";

export interface LossPeriod {
  kind: PeriodKind;
  /** Only for custom; always a valid range (an invalid one never reaches the URL). */
  from: string | null;
  to: string | null;
  flagged: boolean;
}

export const PERIOD_LABELS: Record<PeriodKind, string> = { "7d": "7 วันล่าสุด", month: "เดือนนี้", custom: "กำหนดเอง" };

const DAY_MS = 24 * 3600 * 1000;

export function readPeriod(params: URLSearchParams): LossPeriod {
  const flagged = params.get("flagged") === "1";
  const kind = params.get("period");
  const from = params.get("from");
  const to = params.get("to");
  if (kind === "month") return { kind, from: null, to: null, flagged };
  if (kind === "custom" && from && to && rangeError(from, to) === null) return { kind, from, to, flagged };
  return { kind: "7d", from: null, to: null, flagged };
}

/** The URL search for a period, "" for the default (7 วันล่าสุด, all rows). */
export function periodSearch(period: LossPeriod): string {
  const params = new URLSearchParams();
  if (period.kind !== "7d") params.set("period", period.kind);
  if (period.kind === "custom" && period.from && period.to) {
    params.set("from", period.from);
    params.set("to", period.to);
  }
  if (period.flagged) params.set("flagged", "1");
  const text = params.toString();
  return text ? `?${text}` : "";
}

// Typed routes cannot see a query built at run time (same cast as TableGrid's tablesHref).
export function lossListHref(search: string): Route {
  return `/pos/stock/loss${search}` as Route;
}

export function lossDetailHref(id: string, search: string): Route {
  return `/pos/stock/loss/${id}${search}` as Route;
}

/** The dates the period covers; 7 วันล่าสุด is the server default, from = today − 6. */
export function periodRange(period: LossPeriod, today: string): { from: string; to: string } {
  if (period.kind === "month") return { from: `${today.slice(0, 8)}01`, to: today };
  if (period.kind === "custom" && period.from && period.to) return { from: period.from, to: period.to };
  return { from: addDays(today, -6), to: today };
}

/** The GET query: no dates for 7 วันล่าสุด (the server default), flagged=true for ต้องดู. */
export function lossQuery(period: LossPeriod, today: string, withFlag: boolean): StockLossQuery {
  const dates = period.kind === "7d" ? {} : periodRange(period, today);
  return withFlag && period.flagged ? { ...dates, flagged: "true" } : dates;
}

export function periodText(period: LossPeriod, today: string): string {
  const range = periodRange(period, today);
  return formatDateRange(range.from, range.to);
}

/** The open-now row shows only for a period that ends today (P-5). */
export function endsToday(period: LossPeriod): boolean {
  return period.kind !== "custom";
}

export function rangeError(from: string, to: string): string | null {
  const days = (Date.parse(to) - Date.parse(from)) / DAY_MS + 1;
  if (days < 1) return "วันสิ้นสุดต้องไม่ก่อนวันเริ่มต้น";
  if (days > STOCK_LOSS_MAX_PERIOD_DAYS) return `ช่วงเวลาต้องไม่เกิน ${STOCK_LOSS_MAX_PERIOD_DAYS} วัน`;
  return null;
}
