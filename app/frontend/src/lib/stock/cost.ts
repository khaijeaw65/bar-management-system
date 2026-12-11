import { divRoundHalfUp, toFixedScaled, toScaled } from "./decimal";

export interface CostLine {
  quantity: string;
  averageCost: string | null;
}

export interface DrinkCost {
  cost: string;
  percent: number | null;
}

/**
 * BRIEF-099 P-11 (R6): Σ averageCost × quantity over lines with a known cost, half up to 2 decimals;
 * percent of the price rounded, none when the price is 0. No line with a cost → null (no cost line shown).
 */
export function costPerDrink(lines: readonly CostLine[], price: string): DrinkCost | null {
  const costed = lines.flatMap((line) => {
    const cost = line.averageCost === null ? null : toScaled(line.averageCost, 4);
    const quantity = toScaled(line.quantity, 3);
    return cost === null || quantity === null ? [] : [cost * quantity];
  });
  if (costed.length === 0) return null;
  // cost at scale 4 × quantity at scale 3 = scale 7; to satang (scale 2) divide by 10^5.
  const satang = divRoundHalfUp(
    costed.reduce((sum, value) => sum + value, BigInt(0)),
    BigInt(100000),
  );
  const priceSatang = toScaled(price, 2);
  const percent =
    priceSatang === null || priceSatang === BigInt(0) ? null : Math.round((Number(satang) / Number(priceSatang)) * 100);
  return { cost: toFixedScaled(satang, 2), percent };
}
