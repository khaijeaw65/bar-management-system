import type { PurchaseOrderStatus, ReceiptLineInput } from '@bar/contracts';
import type { IStockReceiveLine } from '../../inventory/domain/stock-ledger.types.js';
import type { IPoItemInfo, IPurchaseOrderLineRecord } from './purchasing.types.js';
import type { IComputedReceiptLines, IReceiptLineInsert, IReceiptValidatedTarget } from './receipt.types.js';

const DECIMAL_PATTERN = /^(\d+)(?:\.(\d+))?$/;

const MAX_QTY_BASE_THOUSANDTHS = 999_999_999_999n; // NUMERIC(12,3)
const MAX_UNIT_COST_TEN_THOUSANDTHS = 999_999_999_999n; // NUMERIC(12,4)
const MAX_RECEIPT_TOTAL_CENTS = 999_999_999_999n; // NUMERIC(12,2)

export type QtyBaseResult =
  | { ok: true; value: string }
  | { ok: false; reason: 'rounds_to_zero' | 'overflow' };

export type DecimalRangeResult =
  | { ok: true; value: string }
  | { ok: false; reason: 'overflow' };

interface ScaledDecimal {
  scaled: bigint;
  scale: number;
}

function parseNonNegative(value: string): ScaledDecimal {
  const match = DECIMAL_PATTERN.exec(value);
  if (!match) throw new Error(`Invalid non-negative decimal: ${value}`);
  const [, whole = '0', fraction = ''] = match;
  return {
    scaled: BigInt(`${whole}${fraction}`),
    scale: fraction.length,
  };
}

function parseFixedScale(value: string, scale: number): bigint {
  const parsed = parseNonNegative(value);
  if (parsed.scale > scale) {
    throw new Error(`Decimal ${value} exceeds scale ${scale}`);
  }
  return parsed.scaled * 10n ** BigInt(scale - parsed.scale);
}

function formatFixedScale(value: bigint, scale: number): string {
  const digits = value.toString().padStart(scale + 1, '0');
  const splitAt = digits.length - scale;
  return `${digits.slice(0, splitAt)}.${digits.slice(splitAt)}`;
}

function roundHalfUpToScale(scaled: bigint, currentScale: number, targetScale: number): bigint {
  if (currentScale <= targetScale) {
    return scaled * 10n ** BigInt(targetScale - currentScale);
  }
  const divisor = 10n ** BigInt(currentScale - targetScale);
  const quotient = scaled / divisor;
  const remainder = scaled % divisor;
  return remainder * 2n >= divisor ? quotient + 1n : quotient;
}

/**
 * X3 conversion (DR-054 A, BRIEF-110 P-1; limits BRIEF-098 P-10 rules 11 & 12), half-up to 3 dp:
 * units_per_purchase is base units per purchase unit, as the stock editor stores it (schema.sql:358), so
 * qty_base = qty_purchase * units_per_purchase. Without a purchase unit one purchase "unit" is the container,
 * or the base unit when there is no container: qty_base = qty_purchase * (container_size ?? 1).
 */
export function computeQtyBaseUnits(
  qtyPurchaseUnits: string,
  unitsPerPurchase: string | null,
  containerSize: string | null,
): QtyBaseResult {
  const q = parseNonNegative(qtyPurchaseUnits);
  const perPurchase = parseNonNegative(unitsPerPurchase ?? containerSize ?? '1');

  const product = q.scaled * perPurchase.scaled;
  const totalScale = q.scale + perPurchase.scale;
  const thousandths = roundHalfUpToScale(product, totalScale, 3);

  if (thousandths === 0n) return { ok: false, reason: 'rounds_to_zero' };
  if (thousandths > MAX_QTY_BASE_THOUSANDTHS) return { ok: false, reason: 'overflow' };
  return { ok: true, value: formatFixedScale(thousandths, 3) };
}

/**
 * X3 unit cost per base unit (BRIEF-098 P-8, P-10 rule 12):
 * unit_cost_base = line_total / qty_base_units, half-up to 4 dp.
 */
export function computeUnitCostBase(lineTotal: string, qtyBaseUnits: string): DecimalRangeResult {
  const cents = parseFixedScale(lineTotal, 2);
  const qtyThousandths = parseFixedScale(qtyBaseUnits, 3);
  if (qtyThousandths <= 0n) throw new Error(`qtyBaseUnits must be positive: ${qtyBaseUnits}`);

  // (cents / 10^2) / (qtyThousandths / 10^3) * 10^4 = (cents * 10^5) / qtyThousandths
  const numerator = cents * 100_000n;
  const quotient = numerator / qtyThousandths;
  const remainder = numerator % qtyThousandths;
  const tenThousandths = remainder * 2n >= qtyThousandths ? quotient + 1n : quotient;

  if (tenThousandths > MAX_UNIT_COST_TEN_THOUSANDTHS) return { ok: false, reason: 'overflow' };
  return { ok: true, value: formatFixedScale(tenThousandths, 4) };
}

/** Exact BigInt sum of 2-decimal line totals checked against NUMERIC(12,2) (P-10 rule 12). */
export function sumReceiptTotal(lineTotals: readonly string[]): DecimalRangeResult {
  let totalCents = 0n;
  for (const lineTotal of lineTotals) {
    totalCents += parseFixedScale(lineTotal, 2);
  }
  if (totalCents > MAX_RECEIPT_TOTAL_CENTS) return { ok: false, reason: 'overflow' };
  return { ok: true, value: formatFixedScale(totalCents, 2) };
}

/** Normalizes a positive quantity string to 3 decimal places for storage/comparison. */
export function normalizeQtyScale3(value: string): string {
  return formatFixedScale(parseFixedScale(value, 3), 3);
}

/** Compares two non-negative 3-dp quantity strings accurately via BigInt. */
export function compareQtyScale3(left: string, right: string): -1 | 0 | 1 {
  const a = parseFixedScale(left, 3);
  const b = parseFixedScale(right, 3);
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

export type ComputedLinesResult =
  | { ok: true; computed: IComputedReceiptLines }
  | { ok: false; message: string };

function buildSingleReceiptLine(
  line: ReceiptLineInput,
  target: IReceiptValidatedTarget,
): { ok: true; insertLine: IReceiptLineInsert; stockLine: IStockReceiveLine | null } | { ok: false; message: string } {
  if (line.inventoryItemId === null) {
    if (line.description === null) return { ok: false, message: 'กรุณากรอกรายละเอียดค่าใช้จ่าย' };
    return {
      ok: true,
      insertLine: {
        inventoryItemId: null,
        description: line.description,
        qtyPurchaseUnits: null,
        qtyBaseUnits: null,
        lineTotal: line.lineTotal,
        unitCostBase: null,
        isExpense: true,
        overOrdered: false,
      },
      stockLine: null,
    };
  }
  return buildItemReceiptLine(line.inventoryItemId, line, target);
}

function buildItemReceiptLine(
  itemId: string,
  line: ReceiptLineInput,
  target: IReceiptValidatedTarget,
): { ok: true; insertLine: IReceiptLineInsert; stockLine: IStockReceiveLine | null } | { ok: false; message: string } {
  if (line.qtyPurchaseUnits === null) return { ok: false, message: 'กรุณากรอกจำนวนที่รับ' };
  const item = requireItem(target.itemsById, itemId);
  const qtyPurchaseUnits = normalizeQtyScale3(line.qtyPurchaseUnits);
  const qtyBase = computeQtyBaseUnits(qtyPurchaseUnits, item.unitsPerPurchase, item.containerSize);
  if (!qtyBase.ok) {
    return {
      ok: false,
      message: qtyBase.reason === 'rounds_to_zero' ? 'จำนวนหน่วยพื้นฐานต้องมากกว่า 0' : 'จำนวนหน่วยพื้นฐานเกินขีดจำกัดที่รองรับ',
    };
  }
  const poLine = target.poLinesByItemId.get(item.id);
  const overOrdered = poLine ? compareQtyScale3(qtyPurchaseUnits, poLine.qtyPurchaseUnits) > 0 : false;
  return buildCategorizedItemLine(item, { qtyPurchaseUnits, qtyBaseUnits: qtyBase.value, lineTotal: line.lineTotal, overOrdered });
}

function buildCategorizedItemLine(
  item: IPoItemInfo,
  fields: { qtyPurchaseUnits: string; qtyBaseUnits: string; lineTotal: string; overOrdered: boolean },
): { ok: true; insertLine: IReceiptLineInsert; stockLine: IStockReceiveLine | null } | { ok: false; message: string } {
  const isExpense = item.category === 'C';
  const unitCost = isExpense ? null : computeUnitCostBase(fields.lineTotal, fields.qtyBaseUnits);
  if (unitCost && !unitCost.ok) return { ok: false, message: 'ต้นทุนต่อหน่วยเกินขีดจำกัดที่รองรับ' };
  const unitCostBase = unitCost ? unitCost.value : null;
  const insertLine: IReceiptLineInsert = {
    inventoryItemId: item.id,
    description: item.name,
    qtyPurchaseUnits: fields.qtyPurchaseUnits,
    qtyBaseUnits: fields.qtyBaseUnits,
    lineTotal: fields.lineTotal,
    unitCostBase,
    isExpense,
    overOrdered: fields.overOrdered,
  };
  const stockLine =
    unitCostBase !== null ? { inventoryItemId: item.id, qtyBase: fields.qtyBaseUnits, unitCostBase } : null;
  return { ok: true, insertLine, stockLine };
}

function requireItem(itemsById: ReadonlyMap<string, IPoItemInfo>, id: string): IPoItemInfo {
  const item = itemsById.get(id);
  if (!item) throw new Error(`Inventory item ${id} missing after validation`);
  return item;
}

/** Computes all stored receipt lines, A/B stock lines, and total (P-7, P-8, P-10 rules 11-12). */
export function computeReceiptLinesAndTotal(
  lines: readonly ReceiptLineInput[],
  target: IReceiptValidatedTarget,
): ComputedLinesResult {
  const insertLines: IReceiptLineInsert[] = [];
  const stockLines: IStockReceiveLine[] = [];
  for (const line of lines) {
    const built = buildSingleReceiptLine(line, target);
    if (!built.ok) return built;
    insertLines.push(built.insertLine);
    if (built.stockLine) stockLines.push(built.stockLine);
  }
  const total = sumReceiptTotal(insertLines.map((line) => line.lineTotal));
  if (!total.ok) return { ok: false, message: 'ยอดรวมใบรับของเกินขีดจำกัดที่รองรับ' };
  return { ok: true, computed: { insertLines, stockLines, total: total.value } };
}

/** P-9 step 6: 'received' when every PO line's received qty >= ordered in purchase units, else 'closed_short'. */
export function resolveReceivedPoStatus(
  poLinesByItemId: ReadonlyMap<string, IPurchaseOrderLineRecord>,
  lines: readonly ReceiptLineInput[],
): PurchaseOrderStatus {
  const receivedByItem = new Map<string, string>();
  for (const line of lines) {
    if (line.inventoryItemId !== null && line.qtyPurchaseUnits !== null) {
      receivedByItem.set(line.inventoryItemId, line.qtyPurchaseUnits);
    }
  }
  for (const [itemId, poLine] of poLinesByItemId) {
    const received = receivedByItem.get(itemId);
    if (!received || compareQtyScale3(received, poLine.qtyPurchaseUnits) < 0) {
      return 'closed_short';
    }
  }
  return 'received';
}
