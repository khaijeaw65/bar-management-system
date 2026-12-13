import type { MenuItem, MenuItemVariant, MenuModifierGroup, MenuModifierOption } from '@bar/contracts';
import type { NewCartLine } from './cart';
import { fromSatang, toSatang } from './money';

/** What the waiter is choosing in the item sheet before it becomes a cart line. */
export interface ItemDraft {
  variantId: string;
  optionIds: string[];
  orderedByName: string | null;
  notes: string;
  quantity: number;
}

export function createItemDraft(item: MenuItem): ItemDraft {
  const variant = item.variants.find((entry) => entry.isAvailable) ?? item.variants[0];
  if (!variant) throw new Error(`menu item ${item.id} has no variants`);
  return { variantId: variant.id, optionIds: [], orderedByName: null, notes: '', quantity: 1 };
}

export function selectedVariant(item: MenuItem, draft: ItemDraft): MenuItemVariant {
  const variant = item.variants.find((entry) => entry.id === draft.variantId);
  if (!variant) throw new Error(`variant ${draft.variantId} is not on item ${item.id}`);
  return variant;
}

/** Options belong to a variant's groups, so switching variant drops them (same as the web draft). */
export function chooseVariant(draft: ItemDraft, variantId: string): ItemDraft {
  return { ...draft, variantId, optionIds: [] };
}

export function setDraftQuantity(draft: ItemDraft, quantity: number): ItemDraft {
  return { ...draft, quantity: Math.min(99, Math.max(1, quantity)) };
}

/** Same rule the server enforces (order-lines.ts:124): a required group needs at least one. */
export function groupMinimum(group: MenuModifierGroup): number {
  return group.isRequired ? Math.max(group.minSelect, 1) : group.minSelect;
}

function chosenIn(draft: ItemDraft, group: MenuModifierGroup): string[] {
  return group.options.filter((option) => draft.optionIds.includes(option.id)).map((option) => option.id);
}

function isSingleChoice(group: MenuModifierGroup): boolean {
  return group.maxSelect === 1;
}

export function toggleOption(draft: ItemDraft, group: MenuModifierGroup, optionId: string): ItemDraft {
  const option = group.options.find((entry) => entry.id === optionId);
  if (!option || isOptionDisabled(draft, group, option)) return draft;
  const chosen = chosenIn(draft, group);
  if (chosen.includes(optionId)) {
    if (isSingleChoice(group) && group.isRequired) return draft;
    return { ...draft, optionIds: draft.optionIds.filter((id) => id !== optionId) };
  }
  const others = isSingleChoice(group) ? draft.optionIds.filter((id) => !chosen.includes(id)) : draft.optionIds;
  return { ...draft, optionIds: [...others, optionId] };
}

export function isOptionDisabled(draft: ItemDraft, group: MenuModifierGroup, option: MenuModifierOption): boolean {
  if (!option.isAvailable) return true;
  if (isSingleChoice(group) || draft.optionIds.includes(option.id)) return false;
  return chosenIn(draft, group).length >= group.maxSelect;
}

export function groupMaxNote(draft: ItemDraft, group: MenuModifierGroup): string | null {
  if (isSingleChoice(group) || chosenIn(draft, group).length < group.maxSelect) return null;
  return `เลือกได้สูงสุด ${group.maxSelect} — เอาออกก่อนเพื่อเลือกอันอื่น`;
}

export function groupLabel(group: MenuModifierGroup): string {
  const minimum = groupMinimum(group);
  if (minimum > 0) return `ต้องเลือก ${minimum}`;
  return `ไม่บังคับ · สูงสุด ${group.maxSelect}`;
}

/** groupId → FieldError text for every group still below its minimum (CD-14 §6). */
export function draftErrors(item: MenuItem, draft: ItemDraft): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const group of selectedVariant(item, draft).modifierGroups) {
    if (chosenIn(draft, group).length < groupMinimum(group)) errors[group.id] = `กรุณาเลือก${group.name}`;
  }
  return errors;
}

function chosenOptions(item: MenuItem, draft: ItemDraft): MenuModifierOption[] {
  const options = selectedVariant(item, draft).modifierGroups.flatMap((group) => group.options);
  return draft.optionIds.flatMap((id) => options.filter((option) => option.id === id));
}

function unitSatang(item: MenuItem, draft: ItemDraft): number {
  const base = toSatang(selectedVariant(item, draft).price);
  return chosenOptions(item, draft).reduce((sum, option) => sum + toSatang(option.priceDelta), base);
}

export function draftTotal(item: MenuItem, draft: ItemDraft): string {
  return fromSatang(unitSatang(item, draft) * draft.quantity);
}

/** A valid draft as a cart line; null while a required group is still missing. */
export function toNewCartLine(item: MenuItem, draft: ItemDraft): NewCartLine | null {
  if (Object.keys(draftErrors(item, draft)).length > 0) return null;
  const variant = selectedVariant(item, draft);
  const options = chosenOptions(item, draft);
  const notes = draft.notes.trim();
  return {
    itemId: item.id,
    itemName: item.name,
    // Only charge lines need the type (cart chip, name rule); other lines keep the 074 shape.
    ...(item.itemType === 'charge' ? { itemType: item.itemType } : {}),
    variantId: variant.id,
    variantName: variant.name,
    modifierOptionIds: options.map((option) => option.id),
    modifierNames: options.map((option) => option.name),
    orderedByName: draft.orderedByName,
    notes: notes.length > 0 ? notes : null,
    quantity: draft.quantity,
    unitPrice: fromSatang(unitSatang(item, draft)),
  };
}
