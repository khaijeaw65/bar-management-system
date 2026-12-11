import { LossReasonSchema, type InvTxType, type InventoryTransaction, type StockListItem } from "@bar/contracts";
import { formatSignedContainers, formatSignedNumber } from "@/lib/stock/signed";
import { compareQty } from "@/lib/stock/loss";
import { formatShortDateTime } from "@/lib/utils/business-date";
import type { BadgeTone } from "../../_components/StockBadge";
import { REASON_LABELS } from "../../loss/_lib/reasons";

// P-9: a type Badge always carries its word; types the board lacks get the labels confirmed at Ready.
export const TYPE_LABELS: Record<InvTxType, { label: string; tone: BadgeTone }> = {
  usage: { label: "ขาย", tone: "neutral" },
  purchase: { label: "รับของ", tone: "success" },
  loss: { label: "เปิดของใหม่", tone: "new" },
  adjustment: { label: "ปรับยอด", tone: "warning" },
  count: { label: "นับ", tone: "info" },
  opening: { label: "ยอดเริ่มต้น", tone: "neutral" },
  cancel: { label: "คืนสต็อก", tone: "neutral" },
  waste: { label: "ของเสีย", tone: "danger" },
};

export const TYPE_CHIPS: ReadonlyArray<{ type: InvTxType | null; label: string }> = [
  { type: null, label: "ทั้งหมด" },
  { type: "usage", label: "ขาย" },
  { type: "purchase", label: "รับของ" },
  { type: "loss", label: "เปิดของใหม่" },
  { type: "adjustment", label: "ปรับยอด" },
  { type: "count", label: "นับ" },
];

const REFERENCES = new Map<string, string>([
  ["order_item", "ออเดอร์"],
  ["container_open", "เปิดของใหม่"],
  ["stock_count", "นับสต็อก"],
  ["stock_receipt", "รับของ"],
]);

export interface HistoryRowView {
  id: string;
  at: string;
  item: string;
  type: { label: string; tone: BadgeTone };
  qty: string;
  increase: boolean;
  by: string;
  reference: string;
}

function referenceOf(row: InventoryTransaction): string {
  if (row.referenceType === "manual") {
    const reason = LossReasonSchema.safeParse(row.reason);
    const label = reason.success ? REASON_LABELS[reason.data] : "—";
    return row.note ? `${label} · ${row.note}` : label;
  }
  // null (opening) or a type this screen does not name → "—" (P-9).
  const reference = row.referenceType === null ? undefined : REFERENCES.get(row.referenceType);
  return reference === undefined ? "—" : reference;
}

export function historyRow(row: InventoryTransaction, item: StockListItem | undefined): HistoryRowView {
  return {
    id: row.id,
    at: formatShortDateTime(row.createdAt),
    item: row.itemName,
    type: TYPE_LABELS[row.txType],
    // An archived item is not in the stock list, so its unit is unknown here: the number alone.
    qty: item ? formatSignedContainers(row.deltaQuantity, item) : formatSignedNumber(row.deltaQuantity),
    increase: compareQty(row.deltaQuantity, "0") > 0,
    by: row.createdBy === null || row.createdBy.displayName === null ? "—" : row.createdBy.displayName,
    reference: referenceOf(row),
  };
}
