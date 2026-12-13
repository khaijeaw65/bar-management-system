import { computeSuggestedQty } from './reorder-math.js';

describe('computeSuggestedQty (BRIEF-113 P-3, DR-054)', () => {
  it('computes AC 1 & run-proof cases accurately with BigInt thousandths', () => {
    // Jim Beam: need = 2*1400 - 800 = 2000, per = 8400 -> ceil(2000/8400) = 1
    expect(
      computeSuggestedQty({
        quantityOnHand: '800.000',
        lowStockThreshold: '1400.000',
        unitsPerPurchase: '8400.000',
        containerSize: '700.000',
      }),
    ).toBe('1.000');

    // Keg: no purchase unit -> per = containerSize 30000; need = 60000 -> 2
    expect(
      computeSuggestedQty({
        quantityOnHand: '0.000',
        lowStockThreshold: '30000.000',
        unitsPerPurchase: null,
        containerSize: '30000.000',
      }),
    ).toBe('2.000');

    // Soda / Tonic: null threshold -> 1.000
    expect(
      computeSuggestedQty({
        quantityOnHand: '0.000',
        lowStockThreshold: null,
        unitsPerPurchase: null,
        containerSize: null,
      }),
    ).toBe('1.000');

    // Run proof Gin: on hand 0, threshold 700, units_per_purchase 8400 -> need 1400 / 8400 -> 1
    expect(
      computeSuggestedQty({
        quantityOnHand: '0.000',
        lowStockThreshold: '700.000',
        unitsPerPurchase: '8400.000',
        containerSize: '700.000',
      }),
    ).toBe('1.000');
  });

  it('floors negative on-hand at 0, rounds up fractional multiples, and enforces minimum 1', () => {
    // Negative on hand: max(-500, 0) = 0 -> need = 2800, per = 700 -> 4
    expect(
      computeSuggestedQty({
        quantityOnHand: '-500.000',
        lowStockThreshold: '1400.000',
        unitsPerPurchase: null,
        containerSize: '700.000',
      }),
    ).toBe('4.000');

    // Fractional remainder rounds up: need = 2*700 - 699.999 = 700.001, per = 700 -> ceil = 2
    expect(
      computeSuggestedQty({
        quantityOnHand: '699.999',
        lowStockThreshold: '700.000',
        unitsPerPurchase: null,
        containerSize: '700.000',
      }),
    ).toBe('2.000');

    // Above 2x threshold (e.g. restock request when stock is plentiful): need <= 0 -> min 1
    expect(
      computeSuggestedQty({
        quantityOnHand: '500.000',
        lowStockThreshold: '200.000',
        unitsPerPurchase: null,
        containerSize: null,
      }),
    ).toBe('1.000');
  });
});
