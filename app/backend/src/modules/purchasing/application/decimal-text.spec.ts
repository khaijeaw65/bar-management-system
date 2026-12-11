import { multiplyMoneyHalfUp, multiplyTrimmed, sumMoney, trimDecimal } from './decimal-text.js';

describe('decimal-text', () => {
  it('trims trailing fractional zeros without grouping separators', () => {
    expect(trimDecimal('2.000')).toBe('2');
    expect(trimDecimal('1.500')).toBe('1.5');
    expect(trimDecimal('1000.000')).toBe('1000');
    expect(trimDecimal('0.050')).toBe('0.05');
    expect(trimDecimal('24')).toBe('24');
  });

  it('multiplies quantities exactly without floating-point drift', () => {
    expect(multiplyTrimmed('2.000', '12.000')).toBe('24');
    expect(multiplyTrimmed('1.500', '12.000')).toBe('18');
    expect(multiplyTrimmed('0.1', '0.2')).toBe('0.02');
    expect(multiplyTrimmed('1000.000', '12.000')).toBe('12000');
  });

  it('multiplies qty and unitCost with half-up rounding to 2 decimals', () => {
    expect(multiplyMoneyHalfUp('2.000', '8520.00')).toBe('17040.00');
    expect(multiplyMoneyHalfUp('0.500', '10.01')).toBe('5.01');
    expect(multiplyMoneyHalfUp('0.500', '10.00')).toBe('5.00');
    expect(multiplyMoneyHalfUp('1.234', '10.00')).toBe('12.34');
    expect(multiplyMoneyHalfUp('1.235', '10.00')).toBe('12.35');
  });

  it('sums large money strings with exact precision', () => {
    expect(sumMoney([])).toBe('0.00');
    expect(sumMoney(['17040.00', '999999999999.99', '0.01'])).toBe('1000000017040.00');
  });
});
