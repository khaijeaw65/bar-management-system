import type { InventoryUnit } from "@bar/contracts";
import { fromScaled, toScaled } from "./decimal";
import { UNIT_WORDS } from "./quantity";

// BRIEF-108 §8: signed values use U+2212 "−" and "+" with thousands separators. formatStock (ASCII "-", no
// separators) stays for the stock list; these are the one formatter for every signed or grouped stock figure.
const MINUS = "−";
const ZERO = BigInt(0);

type ContainerShape = { unit: InventoryUnit; containerName: string | null; containerSize: string | null };

/** "1234567.5" → "1,234,567.5" (the sign is the caller's). */
export function groupDigits(text: string): string {
  const [whole = "", fraction] = text.split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return fraction === undefined ? grouped : `${grouped}.${fraction}`;
}

function scaled(value: string, scale: number): bigint {
  const parsed = toScaled(value, scale);
  if (parsed === null) throw new Error(`unreadable decimal: ${value}`);
  return parsed;
}

function signOf(value: bigint): string {
  if (value === ZERO) return "";
  return value > ZERO ? "+" : MINUS;
}

const abs = (value: bigint) => (value < ZERO ? -value : value);

/** Base units, grouped, no sign: "3800.000" ml → "3,800 ml". */
export function formatBaseQty(value: string, unit: InventoryUnit): string {
  return `${groupDigits(fromScaled(abs(scaled(value, 3)), 3))} ${UNIT_WORDS[unit]}`;
}

/** A signed quantity with no unit (an item whose unit is not known here): "−1,200", "+40". */
export function formatSignedNumber(value: string): string {
  const amount = scaled(value, 3);
  return `${signOf(amount)}${groupDigits(fromScaled(abs(amount), 3))}`;
}

/** A signed base-unit difference: "+120 ml", "−1,200 ml", "0 ml". */
export function formatSignedQty(value: string, unit: InventoryUnit): string {
  return `${formatSignedNumber(value)} ${UNIT_WORDS[unit]}`;
}

/** Signed baht: "+฿120.00", "−฿133.71", "฿0.00". */
export function formatSignedBaht(value: string): string {
  const amount = scaled(value, 2);
  const digits = abs(amount).toString().padStart(3, "0");
  return `${signOf(amount)}฿${groupDigits(digits.slice(0, -2))}.${digits.slice(-2)}`;
}

function splitContainers(amount: bigint, item: ContainerShape): { containers: bigint; rest: bigint } | null {
  const size = item.containerSize === null ? null : toScaled(item.containerSize, 3);
  if (size === null || item.containerName === null || size <= ZERO) return null;
  return { containers: amount / size, rest: amount % size };
}

/** A stock quantity in containers + เศษ: "3 ขวด + 300 ml", "0 ขวด"; below zero → base units ("−20 ml"). */
export function formatContainers(value: string, item: ContainerShape): string {
  const amount = scaled(value, 3);
  const split = amount < ZERO ? null : splitContainers(amount, item);
  if (!split) return amount < ZERO ? `${MINUS}${formatBaseQty(value, item.unit)}` : formatBaseQty(value, item.unit);
  const head = `${groupDigits(split.containers.toString())} ${item.containerName}`;
  return split.rest === ZERO ? head : `${head} + ${formatBaseQty(fromScaled(split.rest, 3), item.unit)}`;
}

/** A signed movement in containers + เศษ, no empty "0 ขวด": "−1 ขวด", "−120 ml", "+1 ขวด + 50 ml". */
export function formatSignedContainers(value: string, item: ContainerShape): string {
  const amount = scaled(value, 3);
  const split = splitContainers(abs(amount), item);
  if (!split || split.containers === ZERO) return formatSignedQty(value, item.unit);
  const head = `${signOf(amount)}${groupDigits(split.containers.toString())} ${item.containerName}`;
  return split.rest === ZERO ? head : `${head} + ${formatBaseQty(fromScaled(split.rest, 3), item.unit)}`;
}
