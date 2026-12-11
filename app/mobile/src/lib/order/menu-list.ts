import type { MenuCategory, MenuItem } from '@bar/contracts';
import { formatMoney } from './money';

export function sortedCategories(categories: readonly MenuCategory[]): MenuCategory[] {
  return [...categories].sort((left, right) => left.sortOrder - right.sortOrder);
}

/** Category sortOrder first, then item sortOrder (brief AC-3). Items of unlisted categories go last. */
export function orderedItems(categories: readonly MenuCategory[], items: readonly MenuItem[]): MenuItem[] {
  const rank = new Map(sortedCategories(categories).map((category, index) => [category.id, index]));
  const categoryRank = (item: MenuItem) => rank.get(item.categoryId) ?? Number.MAX_SAFE_INTEGER;
  return [...items].sort(
    (left, right) => categoryRank(left) - categoryRank(right) || left.sortOrder - right.sortOrder,
  );
}

/** Client-side filter: category chip (null = ทั้งหมด) + case-insensitive substring on the name. */
export function filterItems(items: readonly MenuItem[], categoryId: string | null, search: string): MenuItem[] {
  const needle = search.trim().toLocaleLowerCase();
  return items.filter(
    (item) =>
      (categoryId === null || item.categoryId === categoryId) &&
      (needle === '' || item.name.toLocaleLowerCase().includes(needle)),
  );
}

/** "เริ่มต้น ฿x" when variant prices differ — basePrice is the lowest variant price (menu-write.service.ts:206). */
export function priceLabel(item: MenuItem): string {
  const prices = new Set(item.variants.map((variant) => variant.price));
  return prices.size > 1 ? `เริ่มต้น ${formatMoney(item.basePrice)}` : formatMoney(item.basePrice);
}

export function hasOptions(item: MenuItem): boolean {
  return item.variants.some((variant) => variant.modifierGroups.length > 0);
}

/** Row chip for an item that cannot be ordered now; null when it can. Same split as the POS catalog. */
export function unavailableLabel(item: MenuItem): string | null {
  if (item.availableNow) return null;
  return item.unavailableReason === 'out_of_window' ? 'ยังไม่เปิดขาย' : 'หมด';
}

/** Rows that open the item sheet: available, and not a charge (charge needs a name first — BRIEF-075). */
export function isOrderable(item: MenuItem): boolean {
  return item.availableNow && item.itemType !== 'charge';
}
