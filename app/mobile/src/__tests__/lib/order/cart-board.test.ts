import {
  cartReducer,
  cartSummary,
  createCart,
  editsLocked,
  markUnavailable,
  type CartState,
  type NewCartLine,
} from '../../../lib/order/cart';

const BEER: NewCartLine = {
  itemId: 'f1000001-0000-4000-8000-000000000001',
  itemName: 'ช้างดราฟต์',
  itemType: 'simple',
  variantId: 'f4000001-0000-4000-8000-000000000001',
  variantName: 'แก้ว',
  modifierOptionIds: [],
  modifierNames: [],
  orderedByName: null,
  notes: null,
  quantity: 2,
  unitPrice: '120.00',
};

const HIGHBALL: NewCartLine = {
  ...BEER,
  itemId: 'f1000001-0000-4000-8000-000000000002',
  itemName: 'Jameson ไฮบอล',
  variantId: 'f4000001-0000-4000-8000-000000000002',
  quantity: 1,
  unitPrice: '180.00',
};

function cartWith(...lines: NewCartLine[]): CartState {
  return lines.reduce((state, line) => cartReducer(state, { type: 'add', line }), createCart());
}

describe('cart follows the CD-14 board (BRIEF-075 audit round 2, O5 / O6)', () => {
  it('O5: the total and the count sum live lines only — a void line is struck out of both', () => {
    const state = markUnavailable(cartWith(BEER, HIGHBALL), [{ variantId: HIGHBALL.variantId, reason: 'sold_out' }]);
    expect(cartSummary(state)).toEqual({ count: 2, total: '240.00' });
  });

  it('O5: an all-void cart sums to zero', () => {
    const state = markUnavailable(cartWith(HIGHBALL), [{ variantId: HIGHBALL.variantId, reason: 'out_of_window' }]);
    expect(cartSummary(state)).toEqual({ count: 0, total: '0.00' });
  });

  it('O6: after "closed" the lines are locked (cart·7); a rejected 4xx still edits', () => {
    const closed = cartReducer(cartWith(BEER), { type: 'sendFailed', failure: { kind: 'closed' } });
    expect(editsLocked(closed)).toBe(true);
    const rejected = cartReducer(cartWith(BEER), { type: 'sendFailed', failure: { kind: 'rejected', message: 'ไม่พบรายการ' } });
    expect(editsLocked(rejected)).toBe(false);
  });
});
