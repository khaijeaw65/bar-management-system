import type { StockOverrideRow, StockOverrideStatus } from "@bar/contracts";
import { formatBaseQty, formatContainers } from "@/lib/stock/signed";
import { formatInstantDate, formatShortDateTime } from "@/lib/utils/business-date";
import { formatTHB } from "@/lib/utils/format";
import type { BadgeTone } from "../../_components/StockBadge";

// BRIEF-108 P-4 (rows) and P-5 (dialog body). Claim results per R3-3: เปิดของใหม่ or นับสต็อก, never "รับของ".
const STATUS: Record<StockOverrideStatus, { tone: BadgeTone; label: string }> = {
  open: { tone: "warning", label: "รอตรวจ" },
  met: { tone: "success", label: "ตรงแล้ว" },
  unmet: { tone: "danger", label: "ไม่ตรง" },
};

const RESOLVER: Record<"container_open" | "count", string> = { container_open: "เปิดของใหม่", count: "นับสต็อก" };

export interface OverrideView {
  id: string;
  name: string;
  who: string;
  when: string;
  claim: string;
  badge: { tone: BadgeTone; label: string };
  result: string;
  /** "ตรวจแล้ว · Beam 8 พ.ย." or null while unchecked (then the row offers the button). */
  checked: string | null;
  dialogTitle: string;
  dialogBody: string;
}

const nameOrDash = (name: string | null) => (name === null ? "—" : name);

function claimed(row: StockOverrideRow): string | null {
  return row.claimedQty === null ? null : formatContainers(row.claimedQty, row);
}

function resolution(row: StockOverrideRow): string {
  if (row.resolvedByType === null) return "";
  const day = row.resolvedAt === null ? "" : ` ${formatInstantDate(row.resolvedAt)}`;
  return `${RESOLVER[row.resolvedByType]}${day}`;
}

function unmetText(row: StockOverrideRow): string {
  return row.unmetQty === null ? "—" : formatBaseQty(row.unmetQty, row.unit);
}

function unmetValue(row: StockOverrideRow): string {
  return row.unmetValue === null ? "—" : formatTHB(row.unmetValue);
}

function resultOf(row: StockOverrideRow): string {
  if (row.status === "open") return "รอเปิดของใหม่ หรือนับครั้งถัดไป";
  if (row.status === "met") return resolution(row);
  return `${resolution(row)} · ขาด ${unmetText(row)} · ${unmetValue(row)} (รวมในของหาย)`;
}

function dialogSuffix(row: StockOverrideRow): string {
  if (row.status === "unmet") return ` · ขาด ${unmetText(row)} (${unmetValue(row)}) ยังนับรวมใน ของหาย`;
  if (row.status === "met") return " · ตรงแล้ว";
  return " · ยังรอเปิดของใหม่หรือนับครั้งถัดไป";
}

export function overrideView(row: StockOverrideRow): OverrideView {
  const who = nameOrDash(row.staff.displayName);
  const amount = claimed(row);
  return {
    id: row.id,
    name: row.itemName,
    who,
    when: formatShortDateTime(row.createdAt),
    claim: `${formatContainers(row.systemQty, row)} → ${amount === null ? "ไม่ระบุจำนวน" : `อีก ${amount}`}`,
    badge: STATUS[row.status],
    result: resultOf(row),
    checked:
      row.checkedAt === null
        ? null
        : `ตรวจแล้ว · ${nameOrDash(row.checkedBy === null ? null : row.checkedBy.displayName)} ${formatInstantDate(row.checkedAt)}`,
    dialogTitle: `ตรวจแล้ว · ${row.itemName}`,
    dialogBody: `${who} บอกว่ายังมี ${amount === null ? "—" : amount}${dialogSuffix(row)}`,
  };
}
