import type { InventoryUnit } from "@bar/contracts";
import { divRoundHalfUp, fromScaled, toScaled } from "./decimal";
import { formatSignedBaht, formatSignedQty } from "./signed";
import { UNIT_WORDS, trimQuantity } from "./quantity";

// BRIEF-108 P-6 … P-8 maths on decimal strings: base units at scale 3, never floats.
const ZERO = BigInt(0);
// BRIEF-099 P-6 rule: a number ≥ 0 with at most 3 decimals.
const COUNT_INPUT = /^\d{1,9}(\.\d{1,3})?$/;
export const NOT_A_NUMBER = "กรอกเป็นตัวเลข";

export type CountItem = { name: string; unit: InventoryUnit; containerName: string | null; containerSize: string | null };
/** What is typed on one row: containers (or base units without a container) and the open remainder. */
export type CountEntry = { containers: string; rest: string };

export interface RowCheck {
  /** Base units to send; null = left blank or still invalid. */
  counted: string | null;
  filled: boolean;
  containersError: string | null;
  restError: string | null;
  /** For the Alert body: "เศษ Jameson ต้องน้อยกว่า 700 ml". */
  firstError: string | null;
}

/** The item's container, narrowed once: both name and size, or none. */
export function containerOf(item: CountItem): { name: string; size: string } | null {
  return item.containerName === null || item.containerSize === null ? null : { name: item.containerName, size: item.containerSize };
}

function sizeOf(item: CountItem): bigint | null {
  const container = containerOf(item);
  return container === null ? null : toScaled(container.size, 3);
}

function parse(text: string): bigint | null {
  return COUNT_INPUT.test(text) ? toScaled(text, 3) : null;
}

function restError(rest: string, item: CountItem): string | null {
  if (rest === "") return null;
  const value = parse(rest);
  if (value === null) return NOT_A_NUMBER;
  const container = containerOf(item);
  const size = sizeOf(item);
  if (container !== null && size !== null && value >= size) return `น้อยกว่า ${trimQuantity(container.size)} ${UNIT_WORDS[item.unit]}`;
  return null;
}

/** P-6 / P-7: counted = c × size + r; both blank → null; one blank → 0. Items without a container use c only. */
export function checkCountRow(entry: CountEntry, item: CountItem): RowCheck {
  const containers = entry.containers.trim();
  const rest = sizeOf(item) === null ? "" : entry.rest.trim();
  const containersError = containers !== "" && parse(containers) === null ? NOT_A_NUMBER : null;
  const restProblem = restError(rest, item);
  const filled = containers !== "" || rest !== "";
  const firstError = containersError
    ? `นับได้ ${item.name} ต้องเป็นตัวเลข`
    : restProblem && `เศษ ${item.name} ต้อง${restProblem === NOT_A_NUMBER ? "เป็นตัวเลข" : restProblem}`;
  return { counted: filled && !containersError && !restProblem ? countedBase(containers, rest, item) : null, filled, containersError, restError: restProblem, firstError };
}

function countedBase(containers: string, rest: string, item: CountItem): string {
  const size = sizeOf(item);
  const whole = containers === "" ? ZERO : (parse(containers) ?? ZERO);
  if (size === null) return fromScaled(whole, 3);
  const remainder = rest === "" ? ZERO : (parse(rest) ?? ZERO);
  return fromScaled(divRoundHalfUp(whole * size, BigInt(1000)) + remainder, 3);
}

/** A draft's base units back to the two inputs: 900 on a 700 ml bottle → "1" / "200". */
export function entryFromBase(base: string | null, item: CountItem): CountEntry {
  if (base === null) return { containers: "", rest: "" };
  const value = toScaled(base, 3);
  const size = sizeOf(item);
  if (value === null || size === null || size <= ZERO) return { containers: trimQuantity(base), rest: "" };
  return { containers: (value / size).toString(), rest: fromScaled(value % size, 3) };
}

/** P-8: |diff| ÷ system as a whole percent, half up, with the diff's sign; null when system ≤ 0. */
export function variancePct(difference: string, system: string): number | null {
  const base = toScaled(system, 3);
  const diff = toScaled(difference, 3);
  if (base === null || diff === null || base <= ZERO) return null;
  return Number(divRoundHalfUp(diff * BigInt(100), base));
}

/** P-8 ต่าง: "ตรง" · "−20 ml · −2%" · "+120 ml" when the system was ≤ 0. */
export function formatDifference(difference: string, system: string, unit: InventoryUnit): string {
  if (toScaled(difference, 3) === ZERO) return "ตรง";
  const pct = variancePct(difference, system);
  const qty = formatSignedQty(difference, unit);
  if (pct === null) return qty;
  const sign = difference.trim().startsWith("-") ? "−" : "+";
  return `${qty} · ${sign}${Math.abs(pct)}%`;
}

/** P-8 มูลค่า: "0.00" → "—", else signed baht. */
export function formatDifferenceValue(value: string): string {
  return toScaled(value, 2) === ZERO ? "—" : formatSignedBaht(value);
}
