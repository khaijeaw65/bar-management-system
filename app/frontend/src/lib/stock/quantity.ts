import type { InventoryItem, InventoryUnit, StockStatus } from "@bar/contracts";
import { divRoundHalfUp, fromScaled, toScaled } from "./decimal";

// Board `unitOpts` (CD-16): ml stays ml, piece = ชิ้น, portion = ที่.
export const UNIT_WORDS: Record<InventoryUnit, string> = { ml: "ml", piece: "ชิ้น", portion: "ที่" };

export const STATUS_WORDS: Record<StockStatus, string> = { ok: "ปกติ", low: "ใกล้หมด", out: "หมด" };

type StockShape = Pick<InventoryItem, "category" | "unit" | "containerName" | "containerSize" | "quantityOnHand">;

/** A base-unit decimal string without trailing zeros: "420.000" → "420". */
export function trimQuantity(value: string): string {
  const scaled = toScaled(value, 3);
  return scaled === null ? value : fromScaled(scaled, 3);
}

/**
 * ui.md CD-16 behaviour: floor(qty ÷ size) containers + the remainder in the base unit; no container → base only;
 * category C → "—". Negative stock (it may go below 0) shows in the base unit, a container count would mislead.
 */
export function formatStock(item: StockShape): string {
  if (item.category === "C") return "—";
  const word = UNIT_WORDS[item.unit];
  const quantity = toScaled(item.quantityOnHand, 3);
  const size = item.containerSize === null ? null : toScaled(item.containerSize, 3);
  if (quantity === null || size === null || item.containerName === null || size <= BigInt(0) || quantity < BigInt(0)) {
    // Below zero reads with U+2212 "−", as the signed figures do (signed.ts).
    return `${trimQuantity(item.quantityOnHand).replace(/^-/, "−")} ${word}`;
  }
  const containers = quantity / size;
  const rest = quantity - containers * size;
  const head = `${containers.toString()} ${item.containerName}`;
  return rest === BigInt(0) ? head : `${head} + ${fromScaled(rest, 3)} ${word}`;
}

/** Base units → the number typed in containers (P-6), 3 decimals at most, trailing zeros trimmed. */
export function baseToTyped(base: string, containerSize: string | null): string {
  const value = toScaled(base, 3);
  const size = containerSize === null ? null : toScaled(containerSize, 3);
  if (value === null) return base;
  if (size === null || size <= BigInt(0)) return fromScaled(value, 3);
  return fromScaled(divRoundHalfUp(value * BigInt(1000), size), 3);
}
