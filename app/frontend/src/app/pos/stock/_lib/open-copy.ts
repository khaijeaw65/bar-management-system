import type { ContainerOpenPrevious, ContainerOpenResult, StockListItem } from "@bar/contracts";
import { divRoundHalfUp, toScaled } from "@/lib/stock/decimal";
import { trimQuantity, UNIT_WORDS } from "@/lib/stock/quantity";

export type ToastTone = "success" | "warning" | "info" | "danger";

export interface ToastCopy {
  tone: ToastTone;
  title: string;
  description?: string;
}

/** The open column of one row (P-4, P-9, AC 8): its text, colour, optional bar and whether it can be opened. */
export interface OpenState {
  text: string;
  tone: "muted" | "faint" | "warning" | "danger";
  /** 0–100, null = no bar. */
  barPct: number | null;
  /** The button column: true = the open button, else the note shown instead ("" = nothing). */
  openable: boolean;
  note: string;
}

type Item = Pick<
  StockListItem,
  "name" | "category" | "unit" | "containerName" | "containerSize" | "status" | "sinceOpen"
>;

/** Board `fmt`: a trimmed quantity with thousands separators, "1050.000" → "1,050". */
export function formatAmount(value: string): string {
  const [whole = "", fraction] = trimQuantity(value).split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return fraction === undefined ? grouped : `${grouped}.${fraction}`;
}

/** "27.14" → "27", "12.50" → "13" (P-7: whole, half up). */
// The contract fixes every decimal's format; one that does not parse is a broken response, not a value to guess.
function scaled(value: string, scale: number): bigint {
  const parsed = toScaled(value, scale);
  if (parsed === null) throw new Error(`unreadable decimal from the server: ${value}`);
  return parsed;
}

export function wholePct(pct: string): string {
  return divRoundHalfUp(scaled(pct, 2), BigInt(100)).toString();
}

/** An item that has a container — the only kind that can be opened, so the only kind the open texts are about. */
export type WithContainer<T extends Item> = T & { containerName: string; containerSize: string };

export function hasContainer<T extends Item>(item: T): item is WithContainer<T> {
  return item.containerName !== null && item.containerSize !== null;
}

/** P-12 name meta: "A · ขวด 700 ml", no container → "B · ml", category C → "C · ไม่นับ". */
export function metaOf(item: Item): string {
  if (item.category === "C") return "C · ไม่นับ";
  const unit = UNIT_WORDS[item.unit];
  if (item.containerName === null || item.containerSize === null) return `${item.category} · ${unit}`;
  return `${item.category} · ${item.containerName} ${formatAmount(item.containerSize)} ${unit}`;
}

// P-9: bar width = min(100 %, used ÷ size).
function barPct(used: bigint, size: bigint): number {
  if (size <= BigInt(0)) return 100;
  return Math.min(100, Number((used * BigInt(100)) / size));
}

function soldText(item: WithContainer<Item>, since: NonNullable<Item["sinceOpen"]>): OpenState {
  const sold = `ขายไป ${formatAmount(since.used)} / ${formatAmount(since.size)} ${UNIT_WORDS[item.unit]}`;
  const used = scaled(since.used, 3);
  const size = scaled(since.size, 3);
  const base = { barPct: barPct(used, size), openable: true, note: "" };
  if (used === BigInt(0)) return { ...base, text: `${item.containerName}ใหม่ · ${sold}`, tone: "muted" };
  if (used > size) return { ...base, text: `${sold} · เกิน 1 ${item.containerName}`, tone: "warning" };
  return { ...base, text: sold, tone: "muted" };
}

/**
 * P-4 openable = active, A or B, has a container; P-9 / AC 8 texts for the rest. An out item stays openable:
 * opening the bottle the bar claimed is what settles the claim (design L2, BRIEF-126 P-1).
 */
export function openStateOf(item: Item): OpenState {
  if (item.category === "C") return { text: "ไม่นับสต็อก", tone: "faint", barPct: null, openable: false, note: "ไม่มีภาชนะ" };
  if (!hasContainer(item)) return { text: "—", tone: "faint", barPct: null, openable: false, note: "ไม่มีภาชนะ" };
  if (item.status === "out") return { text: "หมด — รอรับของ", tone: "danger", barPct: null, openable: true, note: "" };
  if (item.sinceOpen === null) return { text: "ยังไม่เคยเปิด", tone: "muted", barPct: null, openable: true, note: "" };
  return soldText(item, item.sinceOpen);
}

function previousBody(item: WithContainer<Item>, previous: ContainerOpenPrevious): string {
  const unit = UNIT_WORDS[item.unit];
  return `${item.containerName}ก่อนขายไป ${formatAmount(previous.used)} / ${formatAmount(previous.size)} ${unit} · หาย ${formatAmount(previous.missing)} ${unit}`;
}

/** P-7 precedence: first → beyond → over → normal. */
export function openedToast(item: WithContainer<Item>, result: ContainerOpenResult): ToastCopy {
  const container = item.containerName;
  const opened = `เปิด ${item.name} ${container}ใหม่แล้ว`;
  const { previous } = result;
  if (previous === null) return { tone: "success", title: opened };
  if (previous.soldBeyond) {
    return {
      tone: "warning",
      title: `${item.name} ขายเกิน 1 ${container}`,
      description: `ขายไป ${formatAmount(previous.used)} ${UNIT_WORDS[item.unit]} ตั้งแต่เปิดครั้งก่อน — อาจลืมกด เปิดของใหม่ · ไม่คิดเป็นของหาย · ครั้งหน้ากดทุกครั้งที่เปิด${container}`,
    };
  }
  if (previous.overThreshold) {
    return {
      tone: "warning",
      title: `เปิด ${item.name} ${container}ใหม่ · หาย ${wholePct(previous.pct)}%`,
      description: `${previousBody(item, previous)} เกินเกณฑ์ — เจ้าของจะเห็นใน ของหาย`,
    };
  }
  return { tone: "success", title: opened, description: `${previousBody(item, previous)} (${wholePct(previous.pct)}%) อยู่ในเกณฑ์` };
}

export function undoneToast(item: WithContainer<Item>): ToastCopy {
  const container = item.containerName;
  return { tone: "info", title: `เลิกเปิด ${item.name} ${container}ใหม่แล้ว`, description: `กลับไปนับ${container}เดิม` };
}

export const UNDO_REFUSED: ToastCopy = { tone: "danger", title: "เลิกทำไม่ได้แล้ว", description: "ถ้าเปิดผิด แจ้งผู้จัดการ" };

export const OPEN_FAILED: ToastCopy = { tone: "danger", title: "เปิดของใหม่ไม่สำเร็จ", description: "ยังไม่ได้บันทึก — กดอีกครั้ง" };

export function openRefused(message: string): ToastCopy {
  return { tone: "danger", title: "เปิดของใหม่ไม่สำเร็จ", description: message };
}
