import { EventReportUnavailableDataSchema, type EventReport, type EventReportUnavailableData, type EventReportWeek } from "@bar/contracts";
import { ApiError } from "@/lib/api/errors";
import { formatTHB } from "@/lib/utils/format";
import { formatDay, splitRange } from "../../../_lib/when";

// BRIEF-115 P-2–P-6: what the night report says about the API's numbers.
export type Tone = "up" | "down" | "neutral";

export interface Line {
  text: string;
  /** Set on a signed amount only; a plain line has none. */
  tone?: Tone;
}

export interface Tile {
  label: string;
  value: Line;
  detail: Line | null;
}

export interface WeekRow {
  date: string;
  label: string;
  value: string;
  isSkipped: boolean;
}

export interface SumRow {
  label: string;
  value: string;
  isTotal: boolean;
}

export interface ReportAlert {
  status: "warning" | "accent";
  title: string;
  body: string | null;
}

const WEEKDAYS = ["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์"];
const SKIPPED = { event: "มีอีเวนต์", before_first_sale: "ก่อนเริ่มขาย" } as const;
const REASONS: Record<EventReportUnavailableData["reason"], string> = {
  draft: "อีเวนต์นี้ยังเป็นร่าง",
  cancelled: "อีเวนต์นี้ถูกยกเลิก",
  not_started: "อีเวนต์ยังไม่เริ่ม",
};
const NONE = "—";
const FULL_WEEKS = 4;
// U+2212, built by hand: formatTHB would print a hyphen.
const MINUS = "−";

const weekday = (report: EventReport) => WEEKDAYS[new Date(`${splitRange(report.startsAt, report.endsAt).date}T00:00:00Z`).getUTCDay()]!;
const money = (value: string) => formatTHB(value.replace(/^-/, ""));
const toneOf = (value: string | null): Tone => {
  if (value === null || Number(value) === 0) return "neutral";
  return Number(value) > 0 ? "up" : "down";
};
const signOf = (value: string, plus: string) => ({ up: plus, down: MINUS, neutral: "" })[toneOf(value)];
const signed = (value: string) => `${signOf(value, "+")}${money(value)}`;
/** The net after the performer fee carries a minus, never a plus (AC 2). */
const net = (value: string) => `${signOf(value, "")}${money(value)}`;
const percent = (value: string) => `${signOf(value, "+")}${value.replace(/^-/, "")} %`;

export function reportTitle(eventTitle: string | undefined, startsAt: string | undefined): string {
  if (startsAt === undefined) return "รายงาน";
  return ["รายงาน ·", eventTitle, formatDay(startsAt)].filter(Boolean).join(" ");
}

export function reportTiles(report: EventReport): Tile[] {
  const { start, end } = splitRange(report.startsAt, report.endsAt);
  const { average, weeksUsed } = report.baseline;
  const { vsBaseline, vsBaselinePercent, netAfterPerformer } = report;
  return [
    { label: "ยอดช่วงงาน", value: { text: money(report.revenue) }, detail: { text: `${formatDay(report.startsAt)} ${start}–${end}` } },
    {
      label: average === null ? "ฐาน" : `ฐาน (เฉลี่ย ${weeksUsed} สัปดาห์)`,
      value: { text: average === null ? NONE : money(average) },
      detail: average === null ? null : { text: `${weekday(report)}ปกติ` },
    },
    {
      label: "เทียบฐาน",
      value: { text: vsBaselinePercent === null ? NONE : percent(vsBaselinePercent) },
      detail: vsBaseline === null ? null : { text: signed(vsBaseline), tone: toneOf(vsBaseline) },
    },
    {
      label: "หลังหักค่านักดนตรี",
      value: { text: netAfterPerformer === null ? NONE : net(netAfterPerformer), tone: toneOf(netAfterPerformer) },
      detail: netAfterPerformer === null ? null : { text: `ค่านักดนตรี ${money(report.performerFee)}` },
    },
  ];
}

export function weeksHeading(report: EventReport): { title: string; window: string } {
  const { start, end } = splitRange(report.startsAt, report.endsAt);
  const count = report.baseline.average === null ? "" : ` ${report.baseline.weeksUsed} สัปดาห์ล่าสุด`;
  return { title: `ฐานเทียบ: ${weekday(report)}ปกติ${count} (ไม่มีอีเวนต์)`, window: `ช่วงเวลาเดียวกัน ${start}–${end}` };
}

function weekRow(week: EventReportWeek): WeekRow {
  const day = formatDay(`${week.date}T00:00:00+07:00`);
  const label = week.skipped === null ? day : `${day} — ข้าม (${SKIPPED[week.skipped]})`;
  return { date: week.date, label, value: week.revenue === null ? NONE : money(week.revenue), isSkipped: week.skipped !== null };
}

/** Oldest first, as the board lists them; the API sends the newest first. */
export const weekRows = (report: EventReport): WeekRow[] => report.baseline.weeks.map(weekRow).reverse();

export function summaryRows(report: EventReport): SumRow[] {
  const line = (label: string, value: string): SumRow => ({ label, value, isTotal: false });
  const { average } = report.baseline;
  const rows = [
    line("ยอดช่วงงาน", money(report.revenue)),
    ...(average === null ? [] : [line("− ฐานเฉลี่ย", `${MINUS}${money(average)}`)]),
    line("− ค่านักดนตรี", `${MINUS}${money(report.performerFee)}`),
  ];
  if (report.netAfterPerformer === null) return rows;
  return [...rows, { label: "ส่วนเพิ่มสุทธิ", value: net(report.netAfterPerformer), isTotal: true }];
}

function notFinal({ openBills }: EventReport): ReportAlert {
  const body =
    openBills > 0
      ? `มีบิลช่วงงานที่ยังไม่ปิด ${openBills} บิล — ตัวเลขอัปเดตเมื่อปิดบิลครบ`
      : "อีเวนต์ยังไม่จบ — ตัวเลขอัปเดตเมื่อจบงานและปิดบิลครบ";
  return { status: "warning", title: "ตัวเลขยังไม่สุดท้าย", body };
}

function shortBaseline(report: EventReport): ReportAlert | null {
  const { average, weeksUsed } = report.baseline;
  const day = weekday(report);
  if (average === null) {
    return { status: "accent", title: `ยังไม่มี${day}ปกติให้เทียบ — ตัวเลขเทียบจะขึ้นเมื่อมีวันปกติอย่างน้อย 1 สัปดาห์`, body: null };
  }
  if (weeksUsed >= FULL_WEEKS) return null;
  const body = `ร้านมี${day}ปกติ (ไม่มีอีเวนต์) แค่ ${weeksUsed} สัปดาห์ — ฐานจะแม่นขึ้นเมื่อครบ ${FULL_WEEKS}`;
  return { status: "accent", title: `ใช้ ${weeksUsed} สัปดาห์ที่มี`, body };
}

/** Warning first. */
export function reportAlerts(report: EventReport): ReportAlert[] {
  const alerts = [report.final ? null : notFinal(report), shortBaseline(report)];
  return alerts.filter((alert) => alert !== null);
}

/** A read that cannot succeed by retrying: what to say instead. Null → a load error with retry. */
export function reportRefusal(error: unknown): { title: string; reason: string | null } | null {
  if (!(error instanceof ApiError)) return null;
  if (error.status === 404) return { title: "ไม่พบอีเวนต์", reason: null };
  if (error.code !== "EVENT_REPORT_UNAVAILABLE") return null;
  const data = EventReportUnavailableDataSchema.safeParse(error.data);
  if (!data.success) return null;
  return { title: "ยังดูรายงานอีเวนต์นี้ไม่ได้", reason: REASONS[data.data.reason] };
}
