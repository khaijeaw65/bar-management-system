import { Pressable, Text, View } from 'react-native';
import { cn } from 'heroui-native';
import type { MenuItem } from '@bar/contracts';
import { PromoLine } from './PromoLine';
import { ToneChip } from './ToneChip';
import { promoLabel } from '../../lib/menu/promo-label';
import { hasOptions, isOrderable, priceLabel, unavailableLabel } from '../../lib/order/menu-list';

export interface MenuRowProps {
  item: MenuItem;
  /** Quantity of this item already in the cart — the row badge (CD-14 J1 E4). */
  inCart: number;
  onPress: (item: MenuItem) => void;
}

/** CD-14 §7 menu row: 2-line name, price right; unavailable rows muted and not tappable (AC-5). */
export function MenuRow({ item, inCart, onPress }: Readonly<MenuRowProps>) {
  const unavailable = unavailableLabel(item);
  const orderable = isOrderable(item);
  const promo = promoLabel(item);
  // The promo line says when it starts, so it stands in for the "ยังไม่เปิดขาย" chip.
  const chip = promo ? null : unavailable;
  return (
    <Pressable
      testID={`menu-row-${item.id}`}
      disabled={!orderable}
      accessibilityRole="button"
      accessibilityState={{ disabled: !orderable }}
      onPress={() => onPress(item)}
      className={cn(
        'min-h-15 px-4 py-3 flex-row items-center gap-3 border-b border-line-hairline',
        unavailable && 'opacity-50',
      )}
    >
      <View className="flex-1 gap-1">
        <Text testID="menu-row-name" numberOfLines={2} className="text-base font-sans-semibold text-text-body">
          {item.name}
        </Text>
        {promo && <PromoLine label={promo} live={item.availableNow} />}
        <View className="flex-row flex-wrap gap-1">
          {chip && <ToneChip label={chip} tone="void" />}
          {item.itemType === 'charge' && <ToneChip label="ค่าบริการ" tone="neutral" />}
          {hasOptions(item) && <ToneChip label="มีตัวเลือก" tone="neutral" />}
        </View>
      </View>
      {inCart > 0 && (
        <View
          testID={`menu-row-badge-${item.id}`}
          className="min-w-7 h-7 px-2 rounded-full bg-accent items-center justify-center"
        >
          <Text className="text-sm font-sans-bold text-text-on-accent tabular-nums">{inCart}</Text>
        </View>
      )}
      <Text className="text-base font-sans-bold text-text-accent tabular-nums">{priceLabel(item)}</Text>
    </Pressable>
  );
}
