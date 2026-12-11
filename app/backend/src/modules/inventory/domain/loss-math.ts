import type { ILossInput, ILossMeasure } from './container-open.types.js';
import { fromThousandths, toThousandths } from './stock-quantity.js';

// BRIEF-094 P-2 (design L1): used = sold + comp + waste of the finished container; missing = size − used.
// Integer maths only (thousandths of a base unit, hundredths of a percent), like BRIEF-087 P-8.
const PCT_PATTERN = /^(\d+)(?:\.(\d{1,2}))?$/;

export function measureLoss(input: ILossInput): ILossMeasure {
  const size = toThousandths(input.containerSize);
  if (size <= 0) throw new Error(`Container size must be > 0: ${input.containerSize}`);
  // Floor at 0: a give-back for a line taken in an earlier container never makes missing exceed size.
  const used = Math.max(0, -toThousandths(input.intervalDelta));
  if (used > size) return soldBeyond(used, size);
  const missing = size - used;
  const pct = percentHundredths(missing, size);
  return {
    used: fromThousandths(used),
    size: fromThousandths(size),
    missing: fromThousandths(missing),
    pct: formatPct(pct),
    overThreshold: pct > toHundredths(input.thresholdPct),
    soldBeyond: false,
  };
}

function soldBeyond(used: number, size: number): ILossMeasure {
  return {
    used: fromThousandths(used),
    size: fromThousandths(size),
    missing: fromThousandths(0),
    pct: formatPct(0),
    overThreshold: false,
    soldBeyond: true,
  };
}

// round(missing / size × 100, 2), half up: both are non-negative integers.
function percentHundredths(missing: number, size: number): number {
  return Math.floor((missing * 10_000 * 2 + size) / (size * 2));
}

function toHundredths(pct: string): number {
  const match = PCT_PATTERN.exec(pct);
  if (!match) throw new Error(`Not a percentage: ${pct}`);
  const [, whole = '0', fraction = ''] = match;
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
}

function formatPct(hundredths: number): string {
  return `${Math.floor(hundredths / 100)}.${String(hundredths % 100).padStart(2, '0')}`;
}
