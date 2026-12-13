import { Text, View } from 'react-native';
import { Button } from 'heroui-native';
import type { UnavailableReason } from '@bar/contracts';
import { lineTotal, type CartLine } from '../../lib/order/cart';
import { formatMoney } from '../../lib/order/money';
import { voidLineLabel } from '../../lib/order/send-copy';
import { ToneChip } from './ToneChip';

export interface VoidLineRowProps {
  line: CartLine;
  reason: UnavailableReason;
  onRemove: (id: string) => void;
}

/** CD-14 cart·5 / ·9 void line: tinted card, "{qty}× name" + chip, void message, struck price, danger "ลบออก", no stepper. */
export function VoidLineRow({ line, reason, onRemove }: Readonly<VoidLineRowProps>) {
  return (
    <View
      testID={`cart-line-${line.id}`}
      className="my-2.5 p-3 gap-2 rounded-xl border bg-status-void-bg border-status-void-border"
    >
      <View className="flex-row items-start gap-2.5">
        <View className="flex-1 gap-0.5">
          <View className="flex-row flex-wrap items-center gap-2">
            <Text numberOfLines={2} className="shrink text-base font-sans-semibold text-text-body">
              {`${line.quantity}× ${line.itemName} · ${line.variantName}`}
            </Text>
            <ToneChip label={reason === 'out_of_window' ? 'หมดเวลาโปร' : 'หมด'} tone="void" />
          </View>
          <Text className="text-sm font-sans-semibold text-status-void-fg">{voidLineLabel(reason)}</Text>
          {line.orderedByName && (
            <Text className="text-sm font-sans text-text-muted">{`สั่งโดย ${line.orderedByName}`}</Text>
          )}
        </View>
        <Text className="text-base font-sans-bold text-text-faint line-through tabular-nums">
          {formatMoney(lineTotal(line))}
        </Text>
      </View>
      <View className="flex-row justify-end">
        <Button
          variant="danger"
          className="min-h-11"
          accessibilityLabel={`ลบ ${line.itemName}`}
          testID={`cart-remove-${line.id}`}
          onPress={() => onRemove(line.id)}
        >
          <Button.Label className="font-sans-semibold">ลบออก</Button.Label>
        </Button>
      </View>
    </View>
  );
}
