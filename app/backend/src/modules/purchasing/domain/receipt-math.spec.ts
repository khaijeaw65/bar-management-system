import {
  compareQtyScale3,
  computeQtyBaseUnits,
  computeUnitCostBase,
  normalizeQtyScale3,
  sumReceiptTotal,
} from './receipt-math.js';

describe('receipt-math (X3, BRIEF-098 P-8, P-10, P-17)', () => {
  it('reproduces P-17 Jim Beam conversion and unit cost (16800.000, 1.0143)', () => {
    const qty = computeQtyBaseUnits('2', '8400.000', '700.000');
    expect(qty).toEqual({ ok: true, value: '16800.000' });
    expect(computeUnitCostBase('17040.00', '16800.000')).toEqual({ ok: true, value: '1.0143' });
  });

  it('reproduces P-17 Lime conversion and unit cost (3000.000, 0.0500)', () => {
    const qty = computeQtyBaseUnits('3', '1000.000', null);
    expect(qty).toEqual({ ok: true, value: '3000.000' });
    expect(computeUnitCostBase('150.00', '3000.000')).toEqual({ ok: true, value: '0.0500' });
  });

  it('reads units_per_purchase as base units: 1 ลัง of 8400 ml is 8400, not × container (DR-054 A)', () => {
    expect(computeQtyBaseUnits('1', '8400.000', '700.000')).toEqual({ ok: true, value: '8400.000' });
  });

  it('without a purchase unit one unit is the container (container 700, upp null → qty × 700)', () => {
    expect(computeQtyBaseUnits('2', null, '700.000')).toEqual({ ok: true, value: '1400.000' });
  });

  it('handles item with no purchase unit (Tonic: container 1, upp null)', () => {
    expect(computeQtyBaseUnits('6', null, '1.000')).toEqual({ ok: true, value: '6.000' });
  });

  it('handles item with neither purchase unit nor container (Soda: both null)', () => {
    expect(computeQtyBaseUnits('5', null, null)).toEqual({ ok: true, value: '5.000' });
  });

  it('detects rounds_to_zero (P-10 rule 11 Dust fixture)', () => {
    expect(computeQtyBaseUnits('0.001', '0.001', null)).toEqual({ ok: false, reason: 'rounds_to_zero' });
  });

  it('detects qty_base overflow past NUMERIC(12,3) (P-10 rule 12 Giant fixture)', () => {
    expect(computeQtyBaseUnits('9999', '999999000.000', '1000.000')).toEqual({ ok: false, reason: 'overflow' });
  });

  it('detects unit_cost_base overflow past NUMERIC(12,4) (P-10 rule 12)', () => {
    expect(computeUnitCostBase('100000.00', '0.001')).toEqual({ ok: false, reason: 'overflow' });
  });

  it('allows zero lineTotal and computes 0.0000 unit cost', () => {
    expect(computeUnitCostBase('0.00', '100.000')).toEqual({ ok: true, value: '0.0000' });
  });

  it('sums receipt totals and detects NUMERIC(12,2) overflow (P-10 rule 12)', () => {
    expect(sumReceiptTotal(['17040.00', '150.00'])).toEqual({ ok: true, value: '17190.00' });
    expect(sumReceiptTotal(['6000000000.00', '6000000000.00'])).toEqual({ ok: false, reason: 'overflow' });
  });

  it('normalizes and compares purchase quantities at scale 3', () => {
    expect(normalizeQtyScale3('2')).toBe('2.000');
    expect(compareQtyScale3('3', '2.000')).toBe(1);
    expect(compareQtyScale3('2', '2.000')).toBe(0);
    expect(compareQtyScale3('1.5', '2.000')).toBe(-1);
  });
});
