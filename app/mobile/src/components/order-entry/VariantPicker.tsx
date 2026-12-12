import { Text, View } from 'react-native';
import { RadioGroup, cn } from 'heroui-native';
import type { MenuItemVariant } from '@bar/contracts';
import { formatMoney } from '../../lib/order/money';

export interface VariantPickerProps {
  variants: MenuItemVariant[];
  value: string;
  onChange: (variantId: string) => void;
}

/** "ตัวเลือก · ต้องเลือก 1" — only shown when the item has more than one variant. */
export function VariantPicker({ variants, value, onChange }: Readonly<VariantPickerProps>) {
  if (variants.length < 2) return null;
  return (
    <View className="gap-2">
      <Text className="text-sm font-sans-semibold text-text-muted">ตัวเลือก · ต้องเลือก 1</Text>
      <RadioGroup value={value} onValueChange={onChange} className="gap-2">
        {variants.map((variant) => (
          <RadioGroup.Item
            key={variant.id}
            value={variant.id}
            isDisabled={!variant.isAvailable}
            className={cn(
              'min-h-12 px-3 rounded-xl border flex-row items-center gap-3',
              variant.id === value ? 'bg-accent-soft border-line-accent' : 'border-line',
            )}
          >
            <Text
              className={cn('flex-1 text-base font-sans', variant.isAvailable ? 'text-text-body' : 'text-text-faint')}
            >
              {variant.isAvailable ? variant.name : `${variant.name} (หมด)`}
            </Text>
            <Text className="text-sm font-sans text-text-muted tabular-nums">{formatMoney(variant.price)}</Text>
          </RadioGroup.Item>
        ))}
      </RadioGroup>
    </View>
  );
}
