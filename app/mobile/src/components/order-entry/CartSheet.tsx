import { Text, View } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import { BottomSheet } from 'heroui-native';
import type { CartLine } from '../../lib/order/cart';
import { formatMoney } from '../../lib/order/money';
import { CartLineRow } from './CartLineRow';

export interface CartSheetProps {
  isOpen: boolean;
  seatLabel: string | null;
  lines: CartLine[];
  total: string;
  onQuantity: (id: string, quantity: number) => void;
  onRemove: (id: string) => void;
  onClose: () => void;
}

/** CD-14 cart·1 without "ส่งออเดอร์" (send = BRIEF-075). Lines arrive newest-first. */
export function CartSheet({
  isOpen,
  seatLabel,
  lines,
  total,
  onQuantity,
  onRemove,
  onClose,
}: Readonly<CartSheetProps>) {
  return (
    <BottomSheet isOpen={isOpen} onOpenChange={(open) => !open && onClose()}>
      <BottomSheet.Portal>
        <BottomSheet.Overlay />
        <BottomSheet.Content
          snapPoints={['92%']}
          enableDynamicSizing={false}
          enableOverDrag={false}
          contentContainerClassName="h-full"
          backgroundClassName="rounded-t-xl bg-surface-overlay"
        >
          {isOpen && (
            <View testID="cart-sheet" className="flex-1 px-4">
              <BottomSheet.Title className="text-lg font-sans-bold text-text-body pb-2">
                {seatLabel ? `ตะกร้า · ${seatLabel}` : 'ตะกร้า'}
              </BottomSheet.Title>
              <ScrollView className="flex-1">
                {lines.map((line) => (
                  <CartLineRow key={line.id} line={line} onQuantity={onQuantity} onRemove={onRemove} />
                ))}
              </ScrollView>
              <View className="flex-row justify-between pt-3 pb-8 border-t border-line">
                <Text className="text-base font-sans-semibold text-text-body">รวม</Text>
                <Text testID="cart-total" className="text-lg font-sans-bold text-text-accent tabular-nums">
                  {formatMoney(total)}
                </Text>
              </View>
            </View>
          )}
        </BottomSheet.Content>
      </BottomSheet.Portal>
    </BottomSheet>
  );
}
