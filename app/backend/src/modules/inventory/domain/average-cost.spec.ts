import { computeWeightedAverageCost, reverseWeightedAverageCost } from './average-cost.js';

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

describe('reverseWeightedAverageCost (BRIEF-104 P-5, P-14)', () => {
  it('reproduces P-14 Jim Beam fixture: (17500 * 1.0137 - 16800 * 1.0143) / 700 = 0.9993', () => {
    expect(
      reverseWeightedAverageCost({
        currentQty: '17500.000',
        currentAvgCost: '1.0137',
        incomingQty: '16800.000',
        incomingUnitCost: '1.0143',
      }),
    ).toBe('0.9993');
  });

  it('keeps currentAvgCost when q_rest = 0 (P-14 Lime fixture) or q_rest < 0 (AC 5)', () => {
    expect(
      reverseWeightedAverageCost({
        currentQty: '3000.000',
        currentAvgCost: '0.0500',
        incomingQty: '3000.000',
        incomingUnitCost: '0.0500',
      }),
    ).toBe('0.0500');

    expect(
      reverseWeightedAverageCost({
        currentQty: '500.000',
        currentAvgCost: '1.0137',
        incomingQty: '16800.000',
        incomingUnitCost: '1.0143',
      }),
    ).toBe('1.0137');
  });

  it('keeps null when currentAvgCost is null', () => {
    expect(
      reverseWeightedAverageCost({
        currentQty: '5000.000',
        currentAvgCost: null,
        incomingQty: '1000.000',
        incomingUnitCost: '1.0000',
      }),
    ).toBeNull();
  });

  it('keeps currentAvgCost when numerator is negative before rounding (incl. tiny negative that would round to 0)', () => {
    expect(
      reverseWeightedAverageCost({
        currentQty: '100.000',
        currentAvgCost: '1.0000',
        incomingQty: '99.000',
        incomingUnitCost: '2.0000',
      }),
    ).toBe('1.0000');

    expect(
      reverseWeightedAverageCost({
        currentQty: '10000.000',
        currentAvgCost: '1.0000',
        incomingQty: '1000.000',
        incomingUnitCost: '10.0001',
      }),
    ).toBe('1.0000');
  });

  it('rounds exact half-up at the 4th decimal place when numerator is non-negative', () => {
    expect(
      reverseWeightedAverageCost({
        currentQty: '3.000',
        currentAvgCost: '1.0001',
        incomingQty: '1.000',
        incomingUnitCost: '1.0000',
      }),
    ).toBe('1.0002');
  });
});
