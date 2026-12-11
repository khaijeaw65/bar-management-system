import { countDifference, differenceValue, lossAfterCount, settleClaim, sumMoney } from './count-math.js';

describe('count-math (BRIEF-096 P-4, P-5, P-8)', () => {
  it('difference = counted − frozen system', () => {
    expect(countDifference('980', '1000.000')).toBe('-20.000');
    expect(countDifference('150', '-90.000')).toBe('240.000');
    expect(countDifference('200', '200.000')).toBe('0.000');
  });

  it('value = difference × cost rounded half away from zero; null cost and zero are 0.00, never -0.00', () => {
    expect(differenceValue('-20.000', '2.0000')).toBe('-40.00');
    expect(differenceValue('0.001', '5.0000')).toBe('0.01');
    expect(differenceValue('-0.001', '5.0000')).toBe('-0.01');
    expect(differenceValue('-0.001', '4.9999')).toBe('0.00');
    expect(differenceValue('-20.000', null)).toBe('0.00');
    expect(differenceValue('0.000', '3.0000')).toBe('0.00');
  });

  it('keeps precision past 2^53 for large quantities at a high cost', () => {
    expect(differenceValue('999999999.999', '99999999.9999')).toBe('99999999999800000.00');
  });

  it('total = sum of the rounded line values', () => {
    expect(sumMoney(['-20.00', '-40.00'])).toBe('-60.00');
    expect(sumMoney(['-0.01', '0.01'])).toBe('0.00');
    expect(sumMoney([])).toBe('0.00');
  });

  it.each([
    ['C 300, O 0, S −90, N 150', '300', '0', '-90', '150', 'unmet', '60.000'],
    ['C 300, O 0, S −90, N 300', '300', '0', '-90', '300', 'met', null],
    ['C 300, O −40, S −90, N 150', '300', '-40', '-90', '150', 'unmet', '100.000'],
    ['shortfall capped at the claim', '50', '0', '0', '0', 'unmet', '50.000'],
    ['no claim, S 200, N 140', null, '0', '200', '140', 'unmet', '60.000'],
    ['no claim, S 200, N 200', null, '0', '200', '200', 'met', null],
    ['no claim, counted above system', null, '0', '-45', '100', 'met', null],
  ])('settles a claim at a count: %s', (_label, claimedQty, atClaim, system, counted, status, unmetQty) => {
    expect(
      settleClaim({ claimedQty, systemQtyAtClaim: atClaim, frozenSystemQty: system, countedQty: counted }),
    ).toEqual({ status, unmetQty });
  });

  it('an open after a count writes off only what the count did not already take', () => {
    expect(lossAfterCount('100.000', '-60.000')).toBe('40.000');
    expect(lossAfterCount('100.000', '30.000')).toBe('100.000');
    expect(lossAfterCount('100.000', '-150.000')).toBe('0.000');
    expect(lossAfterCount('100.000', '0')).toBe('100.000');
  });
});
