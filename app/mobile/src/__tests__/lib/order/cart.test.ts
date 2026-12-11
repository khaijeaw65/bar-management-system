import { PlaceOrderItemSchema } from '@bar/contracts';
import {
  cartBarLabel,
  cartReducer,
  cartSummary,
  createCart,
  lineTotal,
  toPlaceOrderItem,
  type NewCartLine,
} from '../../../lib/order/cart';

const draft: NewCartLine = {
  itemId: 'd0000001-0000-4000-8000-000000000002',
  itemName: 'โอลด์แฟชั่น',
  variantId: 'd1000001-0000-4000-8000-000000000002',
  variantName: 'ปกติ',
  modifierOptionIds: ['d2000001-0000-4000-8000-000000000002', 'd2000001-0000-4000-8000-000000000001'],
  modifierNames: ['ก้อนใหญ่', 'เชอร์รี่'],
  orderedByName: 'ต้น',
  notes: null,
  quantity: 1,
  unitPrice: '300.00',
};

const beer: NewCartLine = {
  itemId: 'd0000001-0000-4000-8000-000000000001',
  itemName: 'ช้างดราฟต์',
  variantId: 'd1000001-0000-4000-8000-000000000001',
  variantName: 'แก้ว',
  modifierOptionIds: [],
  modifierNames: [],
  orderedByName: null,
  notes: null,
  quantity: 2,
  unitPrice: '120.00',
};

describe('cart reducer (AC-7)', () => {
  it('starts empty', () => {
    const cart = createCart();
    expect(cart.lines).toEqual([]);
    expect(cartSummary(cart)).toEqual({ count: 0, total: '0.00' });
  });

  it('merges the same item + options + name + note; a different note is its own line', () => {
    let cart = createCart();
    cart = cartReducer(cart, { type: 'add', line: draft });
    cart = cartReducer(cart, {
      type: 'add',
      line: { ...draft, modifierOptionIds: [...draft.modifierOptionIds].reverse() },
    });
    cart = cartReducer(cart, { type: 'add', line: { ...draft, notes: 'หวานน้อย' } });

    expect(cart.lines).toHaveLength(2);
    // newest first
    expect(cart.lines[0]).toMatchObject({ notes: 'หวานน้อย', quantity: 1 });
    expect(cart.lines[1]).toMatchObject({ notes: null, quantity: 2 });
    expect(cartSummary(cart)).toEqual({ count: 3, total: '900.00' });
    expect(cartBarLabel(cart)).toBe('ตะกร้า 3 รายการ · ฿900.00');
  });

  it('a different name is a separate line', () => {
    let cart = createCart();
    cart = cartReducer(cart, { type: 'add', line: draft });
    cart = cartReducer(cart, { type: 'add', line: { ...draft, orderedByName: 'เอ' } });
    expect(cart.lines).toHaveLength(2);
  });

  it('stepper and ✕ update the total', () => {
    let cart = createCart();
    cart = cartReducer(cart, { type: 'add', line: beer });
    cart = cartReducer(cart, { type: 'add', line: draft });
    const [draftLine, beerLine] = cart.lines;
    expect(lineTotal(beerLine!)).toBe('240.00');
    expect(cartSummary(cart)).toEqual({ count: 3, total: '540.00' });

    cart = cartReducer(cart, { type: 'quantity', id: beerLine!.id, quantity: 3 });
    expect(cartSummary(cart)).toEqual({ count: 4, total: '660.00' });

    cart = cartReducer(cart, { type: 'quantity', id: beerLine!.id, quantity: 0 });
    expect(cart.lines.find((line) => line.id === beerLine!.id)?.quantity).toBe(1);

    cart = cartReducer(cart, { type: 'remove', id: draftLine!.id });
    expect(cart.lines).toHaveLength(1);
    expect(cartSummary(cart)).toEqual({ count: 1, total: '120.00' });
    expect(cartBarLabel(cart)).toBe('ตะกร้า 1 รายการ · ฿120.00');
  });

  it('formats thousands in the bar label', () => {
    let cart = createCart();
    cart = cartReducer(cart, { type: 'add', line: { ...beer, quantity: 11 } });
    expect(cartBarLabel(cart)).toBe('ตะกร้า 11 รายการ · ฿1,320.00');
  });

  it('a line maps to PlaceOrderItemSchema (what BRIEF-075 sends)', () => {
    let cart = createCart();
    cart = cartReducer(cart, { type: 'add', line: draft });
    const item = toPlaceOrderItem(cart.lines[0]!);
    expect(PlaceOrderItemSchema.parse(item)).toEqual({
      variantId: draft.variantId,
      quantity: 1,
      modifierOptionIds: draft.modifierOptionIds,
      orderedByName: 'ต้น',
      notes: null,
    });
  });
});
