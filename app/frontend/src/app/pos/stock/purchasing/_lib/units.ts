import { divRoundHalfUp, fromScaled, pow10, toScaled } from "@/lib/stock/decimal";

// DR-054 A (BRIEF-110 P-4): units_per_purchase is base units per purchase unit, as the stock editor stores it
// ("1 ลัง = 12 ขวด" of 700 ml is 8400). Screens count in containers, so they divide by the container size.
interface PurchaseShape {
  unitsPerPurchase: string | null;
  containerSize: string | null;
}

/** Base units one purchase unit adds — the stored value; no purchase unit → one container, else 1 (backend P-1). */
export function basePerPurchase(line: PurchaseShape): string {
  return line.unitsPerPurchase ?? line.containerSize ?? "1";
}

/** Containers in one purchase unit, half-up 3 dp, trimmed; base units when there is no container; null without a purchase unit. */
export function containersPerPurchase(line: PurchaseShape): string | null {
  if (line.unitsPerPurchase === null) return null;
  const units = toScaled(line.unitsPerPurchase, 3);
  if (units === null) return null;
  if (line.containerSize === null) return fromScaled(units, 3);
  const size = toScaled(line.containerSize, 3);
  if (size === null) return null;
  return fromScaled(divRoundHalfUp(units * pow10(3), size), 3);
}
