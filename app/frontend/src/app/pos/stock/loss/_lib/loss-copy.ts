import type { StockListItem, StockLossRow } from "@bar/contracts";
import { compareQty, isPositiveQty, lossPct, subtractQty, sumMoney, timesQty, valueOf } from "@/lib/stock/loss";
import { UNIT_WORDS } from "@/lib/stock/quantity";
import { formatTHB } from "@/lib/utils/format";
import { formatAmount, metaOf } from "../../_lib/open-copy";
import type { BadgeTone } from "../../_components/StockBadge";

// BRIEF-106 P-3 (list row) and P-4 (tiles). The stock list supplies the container, category and cost; an archived item
// (no stock row) shows its name only and counts cost 0.

export interface LossBadge {
  tone: BadgeTone;
  label: string;
}

export interface LossRowView {
  id: string;
  name: string;
  meta: string | null;
  opened: string;
  used: string;
  unexplained: string;
  danger: boolean;
  value: string;
  valueSub: string | null;
  badges: LossBadge[];
}

export type StockById = ReadonlyMap<string, StockListItem>;

export function rowBadges(row: Pick<StockLossRow, "overThreshold" | "soldBeyond" | "unmetQty">): LossBadge[] {
  return [
    ...(row.overThreshold ? [{ tone: "danger" as const, label: "เกินเกณฑ์" }] : []),
    ...(row.soldBeyond ? [{ tone: "warning" as const, label: "อาจลืมกดเปิดของใหม่" }] : []),
    ...(isPositiveQty(row.unmetQty) ? [{ tone: "warning" as const, label: "ยังมีของ ไม่ตรง" }] : []),
  ];
}

function containerOf(stock: StockListItem | undefined): { name: string; size: string } | null {
  if (!stock?.containerName || !stock.containerSize) return null;
  return { name: stock.containerName, size: stock.containerSize };
}

function unexplainedText(row: StockLossRow, container: { size: string } | null, unit: string): string {
  const missing = subtractQty(row.missing, row.explained);
  if (!isPositiveQty(missing)) return "—";
  const pct = row.opens > 0 && container ? lossPct(missing, timesQty(row.opens, container.size)) : null;
  return pct === null ? `${formatAmount(missing)} ${unit}` : `${formatAmount(missing)} ${unit} · ${pct}%`;
}

function valueSub(row: StockLossRow, stock: StockListItem | undefined, unit: string): string | null {
  if (isPositiveQty(row.unmetQty)) return `รวม ยังมีของ ไม่ตรง ${formatTHB(valueOf(row.unmetQty, stock?.averageCost))}`;
  if (row.soldBeyond) return `ขายเกิน 1 ${stock?.containerName ?? "ภาชนะ"}`;
  if (stock?.averageCost) return `${formatTHB(stock.averageCost)} / ${unit}`;
  return null;
}

export function lossRowView(row: StockLossRow, stock: StockListItem | undefined): LossRowView {
  const unit = UNIT_WORDS[row.unit];
  const container = containerOf(stock);
  const onlySoldBeyond = row.soldBeyond && !row.overThreshold && !isPositiveQty(row.unmetQty);
  return {
    id: row.inventoryItemId,
    name: row.name,
    meta: stock ? metaOf(stock) : null,
    opened: row.opens === 0 ? "—" : `${row.opens}${container ? ` ${container.name}` : ""}`,
    used:
      row.opens === 0 || !container
        ? "—"
        : `${formatAmount(row.used)} / ${formatAmount(timesQty(row.opens, container.size))} ${unit}`,
    unexplained: unexplainedText(row, container, unit),
    danger: row.overThreshold,
    value: onlySoldBeyond && compareQty(row.unaccountedValue, "0") === 0 ? "—" : formatTHB(row.unaccountedValue),
    valueSub: valueSub(row, stock, unit),
    badges: rowBadges(row),
  };
}

export interface LossTile {
  label: string;
  value: string;
  sub: string;
}

/** P-4 over the unfiltered period; threshold is the venue's whole percent. */
export function lossTiles(rows: readonly StockLossRow[], stock: StockById, threshold: string, period: string): LossTile[] {
  const over = rows.filter((row) => row.overThreshold);
  const forgot = rows.filter((row) => row.soldBeyond).length;
  const unmet = rows.filter((row) => isPositiveQty(row.unmetQty)).length;
  const toCheck = rows.filter((row) => row.soldBeyond || isPositiveQty(row.unmetQty)).length;
  const explained = sumMoney(rows.map((row) => valueOf(row.explained, stock.get(row.inventoryItemId)?.averageCost)));
  const [first] = over;
  return [
    { label: "หายรวม (ที่มูลค่าทุน)", value: formatTHB(sumMoney(rows.map((row) => row.unaccountedValue))), sub: period },
    {
      label: `เกินเกณฑ์ ${threshold}%`,
      value: `${over.length} รายการ`,
      sub: first ? `${first.name}${over.length > 1 ? ` อีก ${over.length - 1}` : ""}` : "",
    },
    { label: "ต้องตรวจ", value: String(toCheck), sub: `อาจลืมกด ${forgot} · ยังมีของ ไม่ตรง ${unmet}` },
    { label: "ตัดออกมีเหตุผล", value: `≈ ${formatTHB(explained)}`, sub: "ไม่นับเป็นของหาย" },
  ];
}
