import type { TicketReport } from "@bar/contracts";
import type { ComponentProps } from "react";
import { formatTHB, maskedPhone } from "@/lib/utils/format";
import { formatDayMonth, splitRange } from "../../../_lib/when";
import type { ReportTile } from "../../report/_components/ReportTile";

// P-7: what the ticket report says about the API's numbers.
export interface HoldLine {
  label: string;
  value: string;
}

export interface BuyerRow {
  key: string;
  name: string;
  phone: string;
  qty: number;
  paid: string;
  checkedIn: string;
}

const NONE = "—";

/** The night report's tile, as its component takes it. */
type Tile = ComponentProps<typeof ReportTile>["tile"];

export function reportTitle(eventTitle: string | undefined): string {
  return eventTitle === undefined ? "ตั๋ว" : `ตั๋ว · ${eventTitle}`;
}

/** Unknown while the events list is loading: not "before". */
export function isBeforeStart(startsAt: string | undefined, now: number): boolean {
  return startsAt !== undefined && Date.parse(startsAt) > now;
}

function soldTile({ sold, capacity }: TicketReport): Tile {
  const full = capacity !== null && sold >= capacity;
  const detail =
    capacity === null ? { text: NONE } : { text: `จาก ${capacity} ที่${full ? " · เต็ม" : ""}`, tone: full ? ("up" as const) : undefined };
  return { label: "ขาย", value: { text: String(sold) }, detail };
}

function checkedInDetail({ sold, checkedIn }: TicketReport, before: boolean): string {
  if (sold === 0) return NONE;
  return before ? "ยังไม่เริ่ม" : `${((checkedIn / sold) * 100).toFixed(1)} %`;
}

function revenueDetail({ revenueByPrice }: TicketReport): string {
  if (revenueByPrice.length === 0) return NONE;
  return revenueByPrice.map(({ qty, unitPrice }) => `${qty} × ${formatTHB(unitPrice)}`).join(" + ");
}

export function ticketTiles(report: TicketReport, before: boolean): Tile[] {
  return [
    soldTile(report),
    { label: "เข้างาน", value: { text: String(report.checkedIn) }, detail: { text: checkedInDetail(report, before) } },
    { label: "ยังไม่มา", value: { text: String(report.notArrived) }, detail: report.sold === 0 ? { text: NONE } : null },
    { label: "ค่าตั๋ว (รายได้อื่น)", value: { text: formatTHB(report.revenue) }, detail: { text: revenueDetail(report) } },
  ];
}

/** "10 ธ.ค. 21:03" in Bangkok, with the early bird mark. */
function paidLine(paidAt: string, earlyBird: boolean): string {
  const line = `${formatDayMonth(paidAt)} ${splitRange(paidAt, paidAt).start}`;
  return earlyBird ? `${line} · early bird` : line;
}

export function buyerRows({ buyers }: TicketReport): BuyerRow[] {
  return buyers.map((buyer, index) => ({
    // The API carries no id and two buyers may share a name and time; the list is never re-ordered in place.
    key: `${buyer.paidAt}-${index}`,
    name: buyer.buyerName,
    phone: maskedPhone(buyer.phoneLast4),
    qty: buyer.qty,
    paid: paidLine(buyer.paidAt, buyer.earlyBird),
    checkedIn: `${buyer.checkedIn} / ${buyer.qty}`,
  }));
}

export function holdLines({ holds }: TicketReport): HoldLine[] {
  return [
    { label: "ถือที่ทั้งหมด", value: String(holds.total) },
    { label: `ชำระแล้ว (รวมสลิปช้า ${holds.paidLate})`, value: `${holds.paid} (${holds.paidSeats} ใบ)` },
    { label: "หมดเวลา ไม่ชำระ", value: String(holds.expiredUnpaid) },
    { label: "ในนั้น สลิปช้า — ออกตั๋วได้", value: String(holds.paidLate) },
    { label: "สลิปช้า — เต็ม (คืนเงินนอกระบบ)", value: String(holds.rejectedLate) },
  ];
}
