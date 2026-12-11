import {
  CreateInventoryItemSchema,
  UpdateInventoryItemSchema,
  type CreateInventoryItem,
  type InvCategory,
  type StockListItem,
  type InventoryUnit,
  type UpdateInventoryItem,
} from "@bar/contracts";
import { baseToTyped } from "@/lib/stock/quantity";
import { costPerBase, openingToBase, typedToBase } from "@/lib/stock/units";

// The form needs neither the cost nor the open container: a list item (BRIEF-102) and a saved item both fit.
type EditableItem = Omit<StockListItem, "sinceOpen">;

/** The editor form as typed. With a container, amounts are in containers and cost per container (P-6). */
export interface StockDraft {
  name: string;
  category: InvCategory;
  unit: InventoryUnit;
  hasContainer: boolean;
  containerName: string;
  containerSize: string;
  openingContainers: string;
  openingRest: string;
  openingCost: string;
  threshold: string;
  auto86: boolean;
  purchaseUnit: string;
  perPurchase: string;
}

/** Field key → message. Keys are the API field names, so server and local errors land on the same input. */
export type StockErrors = Partial<Record<string, string>>;

export function emptyStockDraft(): StockDraft {
  return {
    name: "",
    category: "A",
    unit: "ml",
    hasContainer: true,
    containerName: "",
    containerSize: "",
    openingContainers: "",
    openingRest: "",
    openingCost: "",
    threshold: "",
    auto86: true,
    purchaseUnit: "",
    perPurchase: "",
  };
}

export function draftOfItem(item: EditableItem): StockDraft {
  const size = item.containerName === null ? null : item.containerSize;
  return {
    name: item.name,
    category: item.category,
    unit: item.unit,
    hasContainer: item.containerName !== null,
    containerName: item.containerName ?? "",
    containerSize: item.containerSize === null ? "" : baseToTyped(item.containerSize, null),
    openingContainers: "",
    openingRest: "",
    openingCost: "",
    threshold: item.lowStockThreshold === null ? "" : baseToTyped(item.lowStockThreshold, size),
    auto86: item.auto86Enabled,
    purchaseUnit: item.purchaseUnit ?? "",
    perPurchase: item.unitsPerPurchase === null ? "" : baseToTyped(item.unitsPerPurchase, size),
  };
}

export function isStockDirty(base: StockDraft, draft: StockDraft): boolean {
  return JSON.stringify(base) !== JSON.stringify(draft);
}

const NUMBER_ERROR = "ใส่ตัวเลข ทศนิยมไม่เกิน 3 ตำแหน่ง";

interface Converter {
  errors: StockErrors;
  size: string | null;
  /** The base value the item was loaded with, kept as is when its typed text is untouched (no rounding drift). */
  keep: (typed: string, initialTyped: string | undefined, original: string | null | undefined) => string | null | undefined;
}

function converter(draft: StockDraft, initial: StockDraft | undefined): Converter {
  const errors: StockErrors = {};
  const size = draft.hasContainer && draft.containerSize.trim() ? draft.containerSize.trim() : null;
  const sameSize = initial !== undefined && initial.containerSize === draft.containerSize && initial.hasContainer === draft.hasContainer;
  return {
    errors,
    size,
    keep: (typed, initialTyped, original) => (sameSize && typed === initialTyped && original !== undefined ? original : undefined),
  };
}

function amount(convert: Converter, key: string, typed: string, kept: string | null | undefined): string | null {
  if (kept !== undefined) return kept;
  if (!typed.trim()) return null;
  const base = typedToBase(typed.trim(), convert.size);
  if (base === null) convert.errors[key] = NUMBER_ERROR;
  return base ?? typed.trim();
}

function itemFields(draft: StockDraft, convert: Converter, initial?: StockDraft, item?: EditableItem) {
  const tracked = draft.category !== "C";
  const container = draft.hasContainer;
  return {
    name: draft.name,
    category: draft.category,
    unit: draft.unit,
    containerName: container && draft.containerName.trim() ? draft.containerName.trim() : null,
    containerSize: convert.size === null ? null : (typedToBase(convert.size, null) ?? convert.size),
    lowStockThreshold: tracked
      ? amount(convert, "lowStockThreshold", draft.threshold, convert.keep(draft.threshold, initial?.threshold, item?.lowStockThreshold))
      : null,
    auto86Enabled: tracked && draft.auto86,
    purchaseUnit: draft.purchaseUnit.trim() || null,
    unitsPerPurchase: amount(
      convert,
      "unitsPerPurchase",
      draft.perPurchase,
      convert.keep(draft.perPurchase, initial?.perPurchase, item?.unitsPerPurchase),
    ),
  };
}

// P-7: opening stock > 0 needs its cost (the board's "(ไม่บังคับ)" is dropped).
function opening(draft: StockDraft, convert: Converter) {
  if (draft.category === "C") return {};
  const quantity = openingToBase(draft.openingContainers, draft.openingRest, convert.size);
  if (quantity === null) {
    convert.errors.openingQty = NUMBER_ERROR;
    return {};
  }
  const typedCost = draft.openingCost.trim();
  const cost = typedCost ? costPerBase(typedCost, convert.size) : null;
  if (typedCost && cost === null) convert.errors.openingUnitCost = "ใส่ราคา ทศนิยมไม่เกิน 2 ตำแหน่ง";
  if (Number(quantity) > 0 && !typedCost) convert.errors.openingUnitCost = "กรุณากรอกต้นทุนของยอดยกมา";
  if (Number(quantity) === 0 && !typedCost) return {};
  return { openingQty: quantity, openingUnitCost: cost ?? typedCost };
}

function issuesToErrors(issues: ReadonlyArray<{ path: PropertyKey[]; message: string }>): StockErrors {
  const errors: StockErrors = {};
  for (const issue of issues) errors[String(issue.path[0])] ??= issue.message;
  return errors;
}

export type StockValidation<T> = { ok: true; payload: T } | { ok: false; errors: StockErrors };

/** New item: the same schema as the API (DR-004), after the P-6 unit conversions. */
export function validateNew(draft: StockDraft): StockValidation<CreateInventoryItem> {
  const convert = converter(draft, undefined);
  const body = { ...itemFields(draft, convert), ...opening(draft, convert) };
  const parsed = CreateInventoryItemSchema.safeParse(body);
  if (parsed.success && Object.keys(convert.errors).length === 0) return { ok: true, payload: parsed.data };
  return { ok: false, errors: { ...(parsed.success ? {} : issuesToErrors(parsed.error.issues)), ...convert.errors } };
}

/** Edit: the whole form; untouched amounts keep their stored base value. */
export function validateEdit(draft: StockDraft, initial: StockDraft, item: EditableItem): StockValidation<UpdateInventoryItem> {
  const convert = converter(draft, initial);
  const parsed = UpdateInventoryItemSchema.safeParse(itemFields(draft, convert, initial, item));
  if (parsed.success && Object.keys(convert.errors).length === 0) return { ok: true, payload: parsed.data };
  return { ok: false, errors: { ...(parsed.success ? {} : issuesToErrors(parsed.error.issues)), ...convert.errors } };
}
