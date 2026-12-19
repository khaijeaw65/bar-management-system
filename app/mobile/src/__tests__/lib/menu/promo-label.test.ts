import type { MenuItem } from '@bar/contracts';
import { promoLabel } from '../../../lib/menu/promo-label';
import { mockMenuItems } from '../../../mocks/menu';

const found = mockMenuItems.items.find((item) => item.name === 'มาร์การิต้า โปร');
if (!found) throw new Error('promo fixture missing');

const promo: MenuItem = {
  ...found,
  windows: [
    { daysOfWeek: [5, 6], startTime: '21:00', endTime: '22:00' },
    { daysOfWeek: [7], startTime: '10:00', endTime: '11:00' },
  ],
};

describe('promoLabel (BRIEF-095 AC 3)', () => {
  it('in the window → when it ends (first window only)', () => {
    expect(promoLabel({ ...promo, availableNow: true, unavailableReason: null })).toBe('โปร · ถึง 22:00');
  });

  it('out of the window → when it starts', () => {
    expect(promoLabel({ ...promo, availableNow: false, unavailableReason: 'out_of_window' })).toBe('โปร · เริ่ม 21:00');
  });

  it('a sold-out or out-of-stock promo has no promo label', () => {
    expect(promoLabel({ ...promo, availableNow: false, unavailableReason: 'sold_out' })).toBeNull();
    expect(promoLabel({ ...promo, availableNow: false, unavailableReason: 'out_of_stock' })).toBeNull();
  });

  it('a non-promo item or a promo without a window has no promo label', () => {
    expect(promoLabel({ ...promo, isPromo: false, availableNow: false, unavailableReason: 'out_of_window' })).toBeNull();
    expect(promoLabel({ ...promo, windows: [], availableNow: true, unavailableReason: null })).toBeNull();
  });
});
