import { stockStatusOf } from './stock-status.js';

describe('stockStatusOf (P-7)', () => {
  it.each([
    ['A above threshold', { category: 'A', quantityOnHand: '2100.000', lowStockThreshold: '1400.000' }, 'ok'],
    ['A at threshold', { category: 'A', quantityOnHand: '1400.000', lowStockThreshold: '1400.000' }, 'low'],
    ['A below threshold', { category: 'A', quantityOnHand: '700.000', lowStockThreshold: '1400.000' }, 'low'],
    ['A at zero', { category: 'A', quantityOnHand: '0.000', lowStockThreshold: '1400.000' }, 'out'],
    ['B negative', { category: 'B', quantityOnHand: '-5.000', lowStockThreshold: null }, 'out'],
    ['B without threshold', { category: 'B', quantityOnHand: '1.000', lowStockThreshold: null }, 'ok'],
    ['C at zero', { category: 'C', quantityOnHand: '0.000', lowStockThreshold: null }, null],
  ] as const)('%s → %s', (_label, level, expected) => {
    expect(stockStatusOf(level)).toBe(expected);
  });
});
