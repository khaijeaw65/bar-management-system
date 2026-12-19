import type { MenuItem } from '@bar/contracts';

/**
 * Promo sub-line on a menu row (DR-010, CD-14 menu·7), same rule as the web `windowNote`: first window only,
 * no day suffix (BRIEF-095 G1). Null when the item is no promo, or cannot be ordered for another reason.
 */
export function promoLabel(item: MenuItem): string | null {
  const first = item.windows[0];
  if (!item.isPromo || !first) return null;
  if (item.availableNow) return `โปร · ถึง ${first.endTime}`;
  return item.unavailableReason === 'out_of_window' ? `โปร · เริ่ม ${first.startTime}` : null;
}
