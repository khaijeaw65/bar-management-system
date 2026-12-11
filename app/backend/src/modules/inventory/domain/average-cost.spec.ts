import { computeWeightedAverageCost } from './average-cost.js';

describe('computeWeightedAverageCost (X4, BRIEF-098 P-4, P-17)', () => {
  it('reproduces P-17 Jim Beam fixture: (700 * 1.0000 + 16800 * 1.0143) / 17500 = 1.0137', () => {
    expect(
      computeWeightedAverageCost({
        currentQty: '700.000',
        currentAvgCost: '1.0000',
        incomingQty: '16800.000',
        incomingUnitCost: '1.0143',
      }),
    ).toBe('1.0137');
  });

  it('reproduces P-17 Lime fixture when q_old = 0 and avg_old = null', () => {
    expect(
      computeWeightedAverageCost({
        currentQty: '0.000',
        currentAvgCost: null,
        incomingQty: '3000.000',
        incomingUnitCost: '0.0500',
      }),
    ).toBe('0.0500');
  });

  it('uses incoming cost when q_old < 0 (AC 3 negative stock branch)', () => {
    expect(
      computeWeightedAverageCost({
        currentQty: '-50.000',
        currentAvgCost: '2.0000',
        incomingQty: '1000.000',
        incomingUnitCost: '0.0600',
      }),
    ).toBe('0.0600');
  });

  it('uses incoming cost when q_old > 0 but avg_old is null', () => {
    expect(
      computeWeightedAverageCost({
        currentQty: '500.000',
        currentAvgCost: null,
        incomingQty: '1000.000',
        incomingUnitCost: '1.2500',
      }),
    ).toBe('1.2500');
  });

  it('rounds exact half-up at the 4th decimal place', () => {
    expect(
      computeWeightedAverageCost({
        currentQty: '1.000',
        currentAvgCost: '1.0000',
        incomingQty: '1.000',
        incomingUnitCost: '1.0001',
      }),
    ).toBe('1.0001');
  });

  it('handles zero incoming unit cost (free goods diluting average cost)', () => {
    expect(
      computeWeightedAverageCost({
        currentQty: '1000.000',
        currentAvgCost: '2.0000',
        incomingQty: '1000.000',
        incomingUnitCost: '0.0000',
      }),
    ).toBe('1.0000');
  });
});
