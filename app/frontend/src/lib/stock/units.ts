import { divRoundHalfUp, fromScaled, toScaled } from "./decimal";

// BRIEF-099 P-6: with a container, quantities are typed in containers and cost per container; the API gets base units.

/** A typed amount (containers, or base units without a container) → base units, 3 decimals. Invalid → null. */
export function typedToBase(typed: string, containerSize: string | null): string | null {
  const value = toScaled(typed, 3);
  if (value === null) return null;
  if (containerSize === null) return fromScaled(value, 3);
  const size = toScaled(containerSize, 3);
  if (size === null) return null;
  return fromScaled(divRoundHalfUp(value * size, BigInt(1000)), 3);
}

/** Opening stock = containers × size + the opened rest (already in base units). */
export function openingToBase(containers: string, rest: string, containerSize: string | null): string | null {
  const full = typedToBase(containers.trim() || "0", containerSize);
  const opened = toScaled(rest.trim() || "0", 3);
  if (full === null || opened === null) return null;
  const total = toScaled(full, 3);
  return total === null ? null : fromScaled(total + opened, 3);
}

/** Cost per container ÷ size → cost per base unit, ROUND(…, 4) half up: ฿900 ÷ 700 → "1.2857". */
export function costPerBase(costPerContainer: string, containerSize: string | null): string | null {
  const cost = toScaled(costPerContainer, 4);
  if (cost === null) return null;
  if (containerSize === null) return fromScaled(cost, 4);
  const size = toScaled(containerSize, 3);
  if (size === null || size <= BigInt(0)) return null;
  return fromScaled(divRoundHalfUp(cost * BigInt(1000), size), 4);
}
