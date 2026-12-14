import { cartReducer, createCart, unavailableCartLines, type NewCartLine } from '../../../lib/order/cart';
import { mockMenuItems } from '../../../mocks/menu';

function lineFor(name: string): NewCartLine {
  const item = mockMenuItems.items.find((entry) => entry.name === name);
  const variant = item?.variants[0];
  if (!item || !variant) throw new Error(`item ${name} missing`);
  return {
    itemId: item.id,
    itemName: item.name,
    variantId: variant.id,
    variantName: variant.name,
    modifierOptionIds: [],
    modifierNames: [],
    orderedByName: null,
    notes: null,
    quantity: 1,
    unitPrice: variant.price,
  };
}

const cart = [lineFor('ช้างดราฟต์'), lineFor('เนโกรนี')].reduce(
  (state, line) => cartReducer(state, { type: 'add', line }),
  createCart(),
);

describe('unavailableCartLines (BRIEF-095)', () => {
  it("matches lines whose item cannot be ordered, with the item's reason", () => {
    expect(unavailableCartLines(cart.lines, mockMenuItems.items)).toEqual([
      { variantId: lineFor('เนโกรนี').variantId, reason: 'sold_out' },
    ]);
  });

  it('matches nothing for a line already void or for an item no longer listed', () => {
    const lines = unavailableCartLines(cart.lines, mockMenuItems.items);
    const voided = cartReducer(cart, { type: 'markUnavailable', lines });

    expect(unavailableCartLines(voided.lines, mockMenuItems.items)).toEqual([]);
    expect(unavailableCartLines(cart.lines, [])).toEqual([]);
  });
});
