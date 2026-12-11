import { Pressable, Text, View } from 'react-native';
import { Chip, cn } from 'heroui-native';
import type { MenuItem } from '@bar/contracts';
import { hasOptions, isOrderable, priceLabel, unavailableLabel } from '../../lib/order/menu-list';

export interface MenuRowProps {
  item: MenuItem;
  onPress: (item: MenuItem) => void;
}

function RowChip({ label, tone }: Readonly<{ label: string; tone: 'neutral' | 'void' }>) {
  return (
    <Chip
      size="sm"
      className={cn('rounded-full border px-2', tone === 'void' ? 'bg-status-void-bg border-status-void-border' : 'bg-status-neutral-bg border-status-neutral-border')}
    >
      <Chip.Label className={cn('text-xs font-sans', tone === 'void' ? 'text-status-void-fg' : 'text-status-neutral-fg')}>
        {label}
      </Chip.Label>
    </Chip>
  );
}

/** CD-14 §7 menu row: 2-line name, price right; unavailable rows muted and not tappable (AC-5). */
export function MenuRow({ item, onPress }: Readonly<MenuRowProps>) {
  const unavailable = unavailableLabel(item);
  const orderable = isOrderable(item);
  return (
    <Pressable
      testID={`menu-row-${item.id}`}
      disabled={!orderable}
      accessibilityRole="button"
      accessibilityState={{ disabled: !orderable }}
      onPress={() => onPress(item)}
      className={cn('min-h-15 px-4 py-3 flex-row items-center gap-3 border-b border-line-hairline', unavailable && 'opacity-50')}
    >
      <View className="flex-1 gap-1">
        <Text testID="menu-row-name" numberOfLines={2} className="text-base font-semibold font-sans text-text-body">
          {item.name}
        </Text>
        <View className="flex-row flex-wrap gap-1">
          {unavailable && <RowChip label={unavailable} tone="void" />}
          {item.itemType === 'charge' && <RowChip label="ค่าบริการ" tone="neutral" />}
          {hasOptions(item) && <RowChip label="มีตัวเลือก" tone="neutral" />}
        </View>
      </View>
      <Text className="text-base font-bold font-sans text-text-accent tabular-nums">{priceLabel(item)}</Text>
    </Pressable>
  );
}
