import { Pressable, Text, View } from 'react-native';
import type { Payment } from '@bar/contracts';
import { formatMoney } from '../../lib/order/money';

/** entry·3: which transfer the guest made — inside the summary sheet, no second Modal. */
export function PartPicker({ parts, onSelect, onCancel }: Readonly<{ parts: Payment[]; onSelect: (part: Payment) => void; onCancel: () => void }>) {
  return (
    <View className="gap-2">
      <Text className="text-sm font-sans-semibold text-text-body">เลือกยอดที่ลูกค้าโอน</Text>
      {parts.map((part) => (
        <Pressable key={part.id} accessibilityRole="button" className="min-h-11 rounded-xl bg-surface-raised border border-line p-3" onPress={() => onSelect(part)}>
          <Text className="text-sm font-sans text-text-body">{`ส่วนที่ ${part.partNo}/${part.partCount}`}</Text>
          <Text className="text-base font-sans-semibold text-text-body">{formatMoney(part.amount)}</Text>
        </Pressable>
      ))}
      <Pressable accessibilityRole="button" className="min-h-11 justify-center" onPress={onCancel}>
        <Text className="text-center text-sm font-sans text-text-muted">ยกเลิก</Text>
      </Pressable>
    </View>
  );
}
