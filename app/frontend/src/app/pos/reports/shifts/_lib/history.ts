import type { ShiftListItem } from "@bar/contracts";
import { addDays, formatInstantClock, formatInstantDate, formatShortDate } from "@/lib/utils/business-date";
import { formatTHB } from "@/lib/utils/format";

// BRIEF-133 P-3, AC 5–6: the history's pure rules — range → query dates, closed-only list, chip counts, row copy.
export const HISTORY_RANGES = [
  { days: 7, label: "7 วัน" },
  { days: 30, label: "30 วัน" },
  { days: 90, label: "90 วัน" },
] as const;

export type HistoryRange = (typeof HISTORY_RANGES)[number]["days"];

/** The board's SegmentedControl value. */
export const DEFAULT_RANGE: HistoryRange = 30;

export type HistoryFilter = "all" | "pending" | "unchecked";

export const HISTORY_FILTERS: ReadonlyArray<{ value: HistoryFilter; label: string }> = [
  { value: "all", label: "ทั้งหมด" },
  { value: "pending", label: "รอตรวจทาน" },
  { value: "unchecked", label: "มีรายการยังไม่ตรวจ" },
];

/** n days ending today (the venue business date), both ends inclusive. */
export function rangeDates(today: string, days: HistoryRange): { from: string; to: string } {
  return { from: addDays(today, -(days - 1)), to: today };
}

/** A closed shift: the API sets closed_at and closed_by together. */
export type ClosedListItem = ShiftListItem & { closedAt: string; closedByName: string };

function isClosed(item: ShiftListItem): item is ClosedListItem {
  return item.closedAt !== null && item.closedByName !== null;
}

/** The open shift lives on POS กะ, never in the history (Field, triage, 2026-12-13). */
export function closedOnly(items: readonly ShiftListItem[]): ClosedListItem[] {
  return items.filter(isClosed);
}

const MATCHES: Record<HistoryFilter, (item: ShiftListItem) => boolean> = {
  all: () => true,
  pending: (item) => item.reviewedAt === null,
  unchecked: (item) => item.summary.manualUnchecked > 0,
};

export function filterCounts(items: readonly ClosedListItem[]): Record<HistoryFilter, number> {
  return {
    all: items.length,
    pending: items.filter(MATCHES.pending).length,
    unchecked: items.filter(MATCHES.unchecked).length,
  };
}

export function applyFilter(items: readonly ClosedListItem[], filter: HistoryFilter): ClosedListItem[] {
  return items.filter(MATCHES[filter]);
}

export interface HistoryRowCopy {
  date: string;
  shift: string;
  span: string;
  total: string;
  isReviewed: boolean;
  status: string;
  sub: string;
}

/** The review stamp, or null; reviewed_at and reviewed_by are written together (S① P-8). */
export function reviewOf(shift: Pick<ShiftListItem, "reviewedAt" | "reviewedByName">): { at: string; by: string } | null {
  if (shift.reviewedAt === null) return null;
  if (shift.reviewedByName === null) throw new Error("a reviewed shift without its reviewer");
  return { at: shift.reviewedAt, by: shift.reviewedByName };
}

function subLine(item: ClosedListItem): string {
  const review = reviewOf(item);
  if (review) return `โดย ${review.by} ${formatInstantDate(review.at)}`;
  return item.summary.manualUnchecked > 0 ? `ยังไม่ตรวจ ${item.summary.manualUnchecked}` : "";
}

/** One closed shift as the board's histRows line (P-7). */
export function historyRow(item: ClosedListItem): HistoryRowCopy {
  const isReviewed = item.reviewedAt !== null;
  return {
    date: formatShortDate(item.businessDate),
    shift: `กะ ${formatInstantClock(item.openedAt)}`,
    span: `${formatInstantClock(item.openedAt)} → ${formatInstantClock(item.closedAt)} · ปิดโดย ${item.closedByName}`,
    total: formatTHB(item.summary.total),
    isReviewed,
    status: isReviewed ? "ตรวจทานแล้ว" : "รอตรวจทาน",
    sub: subLine(item),
  };
}
