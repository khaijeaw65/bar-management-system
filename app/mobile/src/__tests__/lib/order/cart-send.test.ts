import {
  canSend,
  cartReducer,
  createCart,
  editsLocked,
  markUnavailable,
  toPlaceOrderItem,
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

function lineId(state: CartState, variantId: string): string {
  const line = state.lines.find((entry) => entry.variantId === variantId);
  if (!line) throw new Error(`line ${variantId} missing`);
  return line.id;
}

describe('cart send state (AC-2, AC-3)', () => {
  it('a new cart has no key and is editable', () => {
    const state = cartWith(BEER);
    expect(state.idempotencyKey).toBeNull();
    expect(editsLocked(state)).toBe(false);
    expect(canSend(state)).toBe(true);
  });

  it('sendStart sets the key and locks edits; a network failure keeps the key and the lock', () => {
    let state = cartWith(BEER);
    const id = lineId(state, BEER.variantId);
    state = cartReducer(state, { type: 'sendStart', key: 'key-1' });
    expect(state.idempotencyKey).toBe('key-1');
    expect(editsLocked(state)).toBe(true);

    state = cartReducer(state, { type: 'sendFailed', failure: { kind: 'network' } });
    expect(state.idempotencyKey).toBe('key-1');
    expect(editsLocked(state)).toBe(true);
    expect(canSend(state)).toBe(true);

    const edited = cartReducer(state, { type: 'quantity', id, quantity: 5 });
    expect(edited.lines[0]?.quantity).toBe(2);
    const removed = cartReducer(state, { type: 'remove', id });
    expect(removed.lines).toHaveLength(1);
    const added = cartReducer(state, { type: 'add', line: HIGHBALL });
    expect(added.lines).toHaveLength(1);

    // retry: the key is still the first one
    state = cartReducer(state, { type: 'sendStart', key: state.idempotencyKey ?? 'never' });
    expect(state.idempotencyKey).toBe('key-1');
  });

  it('ITEM_UNAVAILABLE marks the line void, unlocks, and blocks send until it is removed — then the key is gone', () => {
    let state = cartWith(BEER, HIGHBALL);
    state = cartReducer(state, { type: 'sendStart', key: 'key-1' });
    state = cartReducer(state, {
      type: 'sendFailed',
      failure: { kind: 'unavailable', lines: [{ variantId: BEER.variantId, reason: 'sold_out' }] },
    });
    const beer = state.lines.find((line) => line.variantId === BEER.variantId);
    expect(beer?.unavailable).toBe('sold_out');
    expect(state.lines.find((line) => line.variantId === HIGHBALL.variantId)?.unavailable).toBeNull();
    expect(editsLocked(state)).toBe(false);
    expect(canSend(state)).toBe(false);

    state = cartReducer(state, { type: 'remove', id: lineId(state, BEER.variantId) });
    expect(canSend(state)).toBe(true);
    expect(state.idempotencyKey).toBeNull();
  });

  it('markUnavailable only touches matching variants and the send body excludes nothing else', () => {
    const state = markUnavailable(cartWith(BEER, HIGHBALL), [{ variantId: HIGHBALL.variantId, reason: 'out_of_window' }]);
    expect(state.lines.map((line) => [line.variantId, line.unavailable])).toEqual([
      [HIGHBALL.variantId, 'out_of_window'],
      [BEER.variantId, null],
    ]);
    const beer = state.lines.find((line) => line.variantId === BEER.variantId);
    if (!beer) throw new Error('beer missing');
    expect(toPlaceOrderItem(beer)).toEqual({
      variantId: BEER.variantId,
      quantity: 2,
      modifierOptionIds: [],
      orderedByName: null,
      notes: null,
    });
  });

  it('any edit drops the key; reset clears lines, key and failure', () => {
    let state = cartWith(BEER);
    state = cartReducer(state, { type: 'sendStart', key: 'key-1' });
    state = cartReducer(state, { type: 'sendFailed', failure: { kind: 'rejected', message: 'ไม่พบรายการ' } });
    expect(editsLocked(state)).toBe(false);
    state = cartReducer(state, { type: 'quantity', id: lineId(state, BEER.variantId), quantity: 3 });
    expect(state.lines[0]?.quantity).toBe(3);
    expect(state.idempotencyKey).toBeNull();

    state = cartReducer(state, { type: 'reset' });
    expect(state.lines).toEqual([]);
    expect(state.idempotencyKey).toBeNull();
    expect(state.failure).toBeNull();
  });

  it('closed and forbidden failures block send', () => {
    const closed = cartReducer(cartWith(BEER), { type: 'sendFailed', failure: { kind: 'closed' } });
    expect(canSend(closed)).toBe(false);
    const forbidden = cartReducer(cartWith(BEER), { type: 'sendFailed', failure: { kind: 'forbidden' } });
    expect(canSend(forbidden)).toBe(false);
    expect(forbidden.lines).toHaveLength(1);
  });
});
