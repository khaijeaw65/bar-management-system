import type { IClaimInput, IClaimSettlement } from './stock-count.types.js';
import { fromThousandths, toThousandths } from './stock-quantity.js';

// BRIEF-096 P-4 / P-5 / P-8: count maths in integer thousandths (BRIEF-087 P-8). Money goes through BigInt:
// thousandths × ten-thousandths can pass 2^53 for large quantities at a high cost.
const UNIT_COST_PATTERN = /^(\d+)(?:\.(\d{1,4}))?$/;
const MONEY_PATTERN = /^(-?)(\d+)\.(\d{2})$/;
// thousandths × ten-thousandths = 1e-7 baht; one satang (1e-2) = 1e5 of those.
const SATANG_DIVISOR = 100_000n;

/** P-4: difference = counted − system (frozen at submit). */
export function countDifference(countedQty: string, systemQty: string): string {
  return fromThousandths(toThousandths(countedQty) - toThousandths(systemQty));
}

/** P-4: ROUND(difference × cost, 2), half away from zero; a null cost counts 0. */
export function differenceValue(difference: string, unitCost: string | null): string {
  if (unitCost === null) return formatSatang(0n);
  const raw = BigInt(toThousandths(difference)) * toTenThousandths(unitCost);
  return formatSatang(roundHalfAwayFromZero(raw));
}

/** P-4 / P-5: total = Σ of the already rounded line values. */
export function sumMoney(values: readonly string[]): string {
  return formatSatang(values.reduce((total, value) => total + toSatang(value), 0n));
}

/**
 * P-5 (Field, 2026-12-11 — measured from the claim): with a claim C, unmet = min(C, max(0, S − O + C − N)),
 * where O = stock at the claim, S = frozen system qty, N = counted; without one, unmet = max(0, S − N).
 */
export function settleClaim(input: IClaimInput): IClaimSettlement {
  const unmet = unmetThousandths(input);
  if (unmet === 0) return { status: 'met', unmetQty: null };
  return { status: 'unmet', unmetQty: fromThousandths(unmet) };
}

/** P-8: an open's write-off minus what a count in the same interval already took; an increase never adds. */
export function lossAfterCount(missing: string, countNet: string): string {
  const alreadyTaken = Math.max(0, -toThousandths(countNet));
  return fromThousandths(Math.max(0, toThousandths(missing) - alreadyTaken));
}

function unmetThousandths(input: IClaimInput): number {
  const system = toThousandths(input.frozenSystemQty);
  const counted = toThousandths(input.countedQty);
  if (input.claimedQty === null) return Math.max(0, system - counted);
  const claimed = toThousandths(input.claimedQty);
  const atClaim = toThousandths(input.systemQtyAtClaim);
  return Math.min(claimed, Math.max(0, system - atClaim + claimed - counted));
}

function toTenThousandths(unitCost: string): bigint {
  const match = UNIT_COST_PATTERN.exec(unitCost);
  if (!match) throw new Error(`Not a unit cost: ${unitCost}`);
  const [, whole = '0', fraction = ''] = match;
  return BigInt(whole) * 10_000n + BigInt(fraction.padEnd(4, '0'));
}

function roundHalfAwayFromZero(raw: bigint): bigint {
  const magnitude = raw < 0n ? -raw : raw;
  const rounded = (magnitude * 2n + SATANG_DIVISOR) / (SATANG_DIVISOR * 2n);
  return raw < 0n ? -rounded : rounded;
}

function toSatang(money: string): bigint {
  const match = MONEY_PATTERN.exec(money);
  if (!match) throw new Error(`Not a money string: ${money}`);
  const [, sign, whole = '0', fraction = '00'] = match;
  const magnitude = BigInt(whole) * 100n + BigInt(fraction);
  return sign === '-' ? -magnitude : magnitude;
}

// "0.00" never "-0.00": the sign comes only from a non-zero amount.
function formatSatang(satang: bigint): string {
  const magnitude = satang < 0n ? -satang : satang;
  const sign = satang < 0n ? '-' : '';
  return `${sign}${magnitude / 100n}.${String(magnitude % 100n).padStart(2, '0')}`;
}
