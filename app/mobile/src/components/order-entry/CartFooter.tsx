import { Text, View } from 'react-native';
import { Button } from 'heroui-native';
import { formatMoney } from '../../lib/order/money';

export interface CartFooterProps {
  total: string;
  canSend: boolean;
  isPending: boolean;
  /** cart·6: the primary reads "ลองส่งอีกครั้ง" (same Idempotency-Key). */
  isRetry: boolean;
  onSend: () => void;
  onDiscard: () => void;
}

function sendLabel(isPending: boolean, isRetry: boolean): string {
  if (isPending) return 'กำลังส่ง…';
  return isRetry ? 'ลองส่งอีกครั้ง' : 'ส่งออเดอร์';
}

/** Total, primary lg "ส่งออเดอร์" (≥ 52 px) and danger "ทิ้งตะกร้า" below it (Builder's choice placement). */
export function CartFooter({ total, canSend, isPending, isRetry, onSend, onDiscard }: Readonly<CartFooterProps>) {
  return (
    <View className="pt-3 pb-8 gap-3 border-t border-line">
      <View className="flex-row justify-between">
        <Text className="text-base font-sans-semibold text-text-body">รวม</Text>
        <Text testID="cart-total" className="text-lg font-sans-bold text-text-accent tabular-nums">
          {formatMoney(total)}
        </Text>
      </View>
      <Button testID="cart-send" size="lg" isDisabled={!canSend} className="min-h-13 bg-accent" onPress={onSend}>
        <Button.Label className="text-base font-sans-bold text-text-on-accent">
          {sendLabel(isPending, isRetry)}
        </Button.Label>
      </Button>
      <Button testID="cart-discard" variant="danger" className="min-h-11" isDisabled={isPending} onPress={onDiscard}>
        <Button.Label className="font-sans-semibold">ทิ้งตะกร้า</Button.Label>
      </Button>
    </View>
  );
}
