import { cartReducer, createCart, type CartState, type NewCartLine } from '../../../lib/order/cart';

function line(n: number, itemName: string): NewCartLine {
  return {
    itemId: `f1000001-0000-4000-8000-00000000000${n}`,
    itemName,
    variantId: `f4000001-0000-4000-8000-00000000000${n}`,
    variantName: 'แก้ว',
    modifierOptionIds: [],
    modifierNames: [],
    orderedByName: null,
    notes: null,
    quantity: 1,
    unitPrice: '120.00',
  };
}

describe('cartReducer markUnavailable (BRIEF-095 AC 1)', () => {
  it('voids only the matching line and records no send failure', () => {
    const two: CartState = [line(1, 'ช้างดราฟต์'), line(5, 'มาร์การิต้า โปร')].reduce(
      (state, next) => cartReducer(state, { type: 'add', line: next }),
      createCart(),
    );

    const after = cartReducer(two, {
      type: 'markUnavailable',
      lines: [{ variantId: line(5, 'มาร์การิต้า โปร').variantId, reason: 'out_of_window' }],
    });

    expect(after).toMatchObject({
      failure: null,
      lines: [
        { itemName: 'มาร์การิต้า โปร', unavailable: 'out_of_window' },
        { itemName: 'ช้างดราฟต์', unavailable: null },
      ],
    });
  });
});
