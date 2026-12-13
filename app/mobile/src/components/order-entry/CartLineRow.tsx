import { Text, View } from 'react-native';
import { Button } from 'heroui-native';
import { lineTotal, type CartLine } from '../../lib/order/cart';
import { formatMoney } from '../../lib/order/money';
import { QtyStepper } from './QtyStepper';
import { ToneChip } from './ToneChip';
import { VoidLineRow } from './VoidLineRow';

export interface CartLineRowProps {
  line: CartLine;
  onQuantity: (id: string, quantity: number) => void;
  onRemove: (id: string) => void;
  /** Cart locked while sending / after an ambiguous failure (C5). */
  locked: boolean;
}

/** CD-14 cart·1 line: name · variant, modifiers, "สั่งโดย {name}", note, stepper, price, ✕; a void line is `VoidLineRow`. */
export function CartLineRow({ line, onQuantity, onRemove, locked }: Readonly<CartLineRowProps>) {
  if (line.unavailable) return <VoidLineRow line={line} reason={line.unavailable} onRemove={onRemove} />;
  return (
    <View testID={`cart-line-${line.id}`} className="py-3 gap-2 border-b border-line-hairline">
      <View className="flex-row items-start gap-2">
        <View className="flex-1 gap-0.5">
          <Text
            numberOfLines={2}
            className="text-base font-sans-semibold text-text-body"
          >{`${line.itemName} · ${line.variantName}`}</Text>
          {line.itemType === 'charge' && <ToneChip label="ค่าบริการ" tone="neutral" />}
          {line.modifierNames.length > 0 && (
            <Text className="text-sm font-sans text-text-muted">{line.modifierNames.join(', ')}</Text>
          )}
          {line.orderedByName && (
            <Text className="text-sm font-sans text-text-muted">{`สั่งโดย ${line.orderedByName}`}</Text>
          )}
          {line.notes && <Text className="text-sm font-sans text-text-faint">{line.notes}</Text>}
        </View>
        <Button
          isIconOnly
          variant="ghost"
          accessibilityLabel={`ลบ ${line.itemName}`}
          testID={`cart-remove-${line.id}`}
          isDisabled={locked}
          className="min-h-11 min-w-11"
          onPress={() => onRemove(line.id)}
        >
          <Button.Label className="text-base font-sans text-text-muted">✕</Button.Label>
        </Button>
      </View>
      <View className="flex-row items-center justify-between">
        <QtyStepper
          testID={`cart-qty-${line.id}`}
          size="md"
          value={line.quantity}
          isDisabled={locked}
          onChange={(qty) => onQuantity(line.id, qty)}
        />
        <Text className="text-base font-sans-bold text-text-body tabular-nums">{formatMoney(lineTotal(line))}</Text>
      </View>
    </View>
  );
}
