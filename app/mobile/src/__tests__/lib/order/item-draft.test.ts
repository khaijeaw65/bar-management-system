import type { MenuItem, MenuModifierGroup } from '@bar/contracts';
import { mockMenuItems } from '../../../mocks/menu';
import {
  chooseVariant,
  createItemDraft,
  draftErrors,
  draftTotal,
  groupMaxNote,
  groupMinimum,
  isOptionDisabled,
  setDraftQuantity,
  toggleOption,
  toNewCartLine,
} from '../../../lib/order/item-draft';

function itemNamed(name: string): MenuItem {
  const item = mockMenuItems.items.find((entry) => entry.name === name);
  if (!item) throw new Error(`fixture ${name} missing`);
  return item;
}

function groupNamed(item: MenuItem, variantId: string, name: string): MenuModifierGroup {
  const variant = item.variants.find((entry) => entry.id === variantId);
  const group = variant?.modifierGroups.find((entry) => entry.name === name);
  if (!group) throw new Error(`group ${name} missing`);
  return group;
}

function optionId(group: MenuModifierGroup, name: string): string {
  const option = group.options.find((entry) => entry.name === name);
  if (!option) throw new Error(`option ${name} missing`);
  return option.id;
}

describe('item draft — โอลด์แฟชั่น (AC-6)', () => {
  const oldFashioned = itemNamed('โอลด์แฟชั่น');
  const [regular, double] = oldFashioned.variants;

  it('fixture shape: 2 variants, required ice group, toppings max 2', () => {
    expect(oldFashioned.variants).toHaveLength(2);
    const ice = groupNamed(oldFashioned, regular!.id, 'ระดับน้ำแข็ง');
    const toppings = groupNamed(oldFashioned, regular!.id, 'ท็อปปิ้ง');
    expect(ice.isRequired).toBe(true);
    expect(groupMinimum(ice)).toBe(1);
    expect(ice.maxSelect).toBe(1);
    expect(toppings.isRequired).toBe(false);
    expect(groupMinimum(toppings)).toBe(0);
    expect(toppings.maxSelect).toBe(2);
  });

  it('preselects the first available variant, quantity 1, nothing chosen', () => {
    const draft = createItemDraft(oldFashioned);
    expect(draft.variantId).toBe(regular!.id);
    expect(draft.optionIds).toEqual([]);
    expect(draft.quantity).toBe(1);
    expect(draft.orderedByName).toBeNull();
    expect(draft.notes).toBe('');
  });

  it('skips an unavailable first variant', () => {
    const firstSoldOut: MenuItem = {
      ...oldFashioned,
      variants: [{ ...regular!, isAvailable: false }, double!],
    };
    expect(createItemDraft(firstSoldOut).variantId).toBe(double!.id);
  });

  it('adding without ice gives "กรุณาเลือกระดับน้ำแข็ง" and no cart line', () => {
    const draft = createItemDraft(oldFashioned);
    const ice = groupNamed(oldFashioned, regular!.id, 'ระดับน้ำแข็ง');
    expect(draftErrors(oldFashioned, draft)).toEqual({ [ice.id]: 'กรุณาเลือกระดับน้ำแข็ง' });
    expect(toNewCartLine(oldFashioned, draft)).toBeNull();
  });

  it('ice is a single choice: picking another replaces the first', () => {
    const ice = groupNamed(oldFashioned, regular!.id, 'ระดับน้ำแข็ง');
    let draft = createItemDraft(oldFashioned);
    draft = toggleOption(draft, ice, optionId(ice, 'ก้อนใหญ่'));
    draft = toggleOption(draft, ice, optionId(ice, 'ปกติ'));
    expect(draft.optionIds).toEqual([optionId(ice, 'ปกติ')]);
    expect(draftErrors(oldFashioned, draft)).toEqual({});
  });

  it('3rd topping is disabled with the max note and cannot be added', () => {
    const toppings = groupNamed(oldFashioned, regular!.id, 'ท็อปปิ้ง');
    const [first, second, third] = toppings.options;
    let draft = createItemDraft(oldFashioned);
    expect(groupMaxNote(draft, toppings)).toBeNull();
    draft = toggleOption(draft, toppings, first!.id);
    draft = toggleOption(draft, toppings, second!.id);

    expect(isOptionDisabled(draft, toppings, third!)).toBe(true);
    expect(isOptionDisabled(draft, toppings, first!)).toBe(false);
    expect(groupMaxNote(draft, toppings)).toBe('เลือกได้สูงสุด 2 — เอาออกก่อนเพื่อเลือกอันอื่น');

    const blocked = toggleOption(draft, toppings, third!.id);
    expect(blocked.optionIds).toEqual([first!.id, second!.id]);

    const removed = toggleOption(draft, toppings, first!.id);
    expect(removed.optionIds).toEqual([second!.id]);
    expect(isOptionDisabled(removed, toppings, third!)).toBe(false);
  });

  it('button total = (variant + options) × qty, in satang', () => {
    const ice = groupNamed(oldFashioned, regular!.id, 'ระดับน้ำแข็ง');
    const toppings = groupNamed(oldFashioned, regular!.id, 'ท็อปปิ้ง');
    const [first, second] = toppings.options;
    let draft = createItemDraft(oldFashioned);
    draft = toggleOption(draft, ice, optionId(ice, 'ก้อนใหญ่'));
    draft = toggleOption(draft, toppings, first!.id);
    draft = toggleOption(draft, toppings, second!.id);
    draft = setDraftQuantity(draft, 2);

    // fixture: ปกติ 280.00 + ก้อนใหญ่ 0.00 + เชอร์รี่ 20.00 + เปลือกส้ม 10.00 = 310.00 × 2
    expect([regular!.price, first!.priceDelta, second!.priceDelta]).toEqual(['280.00', '20.00', '10.00']);
    expect(draftTotal(oldFashioned, draft)).toBe('620.00');
  });

  it('quantity is clamped to 1–99', () => {
    const draft = createItemDraft(oldFashioned);
    expect(setDraftQuantity(draft, 0).quantity).toBe(1);
    expect(setDraftQuantity(draft, 120).quantity).toBe(99);
  });

  it('changing variant clears the chosen options', () => {
    const ice = groupNamed(oldFashioned, regular!.id, 'ระดับน้ำแข็ง');
    let draft = createItemDraft(oldFashioned);
    draft = toggleOption(draft, ice, optionId(ice, 'ก้อนใหญ่'));
    draft = chooseVariant(draft, double!.id);
    expect(draft.variantId).toBe(double!.id);
    expect(draft.optionIds).toEqual([]);
  });

  it('a valid draft becomes the cart line BRIEF-075 sends', () => {
    const ice = groupNamed(oldFashioned, regular!.id, 'ระดับน้ำแข็ง');
    let draft = createItemDraft(oldFashioned);
    draft = toggleOption(draft, ice, optionId(ice, 'ก้อนใหญ่'));
    draft = { ...draft, orderedByName: 'ต้น', notes: '  หวานน้อย ' };
    expect(toNewCartLine(oldFashioned, draft)).toEqual({
      itemId: oldFashioned.id,
      itemName: 'โอลด์แฟชั่น',
      variantId: regular!.id,
      variantName: regular!.name,
      modifierOptionIds: [optionId(ice, 'ก้อนใหญ่')],
      modifierNames: ['ก้อนใหญ่'],
      orderedByName: 'ต้น',
      notes: 'หวานน้อย',
      quantity: 1,
      unitPrice: '280.00',
    });
  });
});
