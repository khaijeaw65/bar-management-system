import { fromThousandths, toThousandths } from './stock-quantity.js';

describe('stock quantity in thousandths (P-8)', () => {
  it.each([
    ['45', 45_000],
    ['45.000', 45_000],
    ['0.1', 100],
    ['1.25', 1_250],
    ['-15.000', -15_000],
    ['600000000', 600_000_000_000],
  ])('reads %s as %i', (quantity, thousandths) => {
    expect(toThousandths(quantity)).toBe(thousandths);
  });

  it.each([
    [90_000, '90.000'],
    [-90_000, '-90.000'],
    [1_250, '1.250'],
    [5, '0.005'],
    [-5, '-0.005'],
    [0, '0.000'],
    [-1_200_000_000_000, '-1200000000.000'],
  ])('writes %i as %s', (thousandths, quantity) => {
    expect(fromThousandths(thousandths)).toBe(quantity);
  });

  it('adds without float drift', () => {
    expect(fromThousandths(toThousandths('0.1') + toThousandths('0.2'))).toBe('0.300');
  });

  it('refuses anything that is not a quantity', () => {
    expect(() => toThousandths('abc')).toThrow('Not a stock quantity');
    expect(() => toThousandths('1.2345')).toThrow('Not a stock quantity');
    expect(() => fromThousandths(1.5)).toThrow('Not a whole number');
  });
});
