import { Text, View } from 'react-native';
import { Button } from 'heroui-native';
import { formatMoney } from '../../lib/order/money';

/** send: cart·1 / ·5 / ·11 · retry: cart·6 (same Idempotency-Key) · closed: cart·7. */
export type CartFooterMode = 'send' | 'retry' | 'closed';

export interface CartFooterProps {
  total: string;
  mode: CartFooterMode;
  canSend: boolean;
  isPending: boolean;
  onSend: () => void;
  onBackToQueue: () => void;
  onDiscard: () => void;
}

function sendLabel(isPending: boolean, mode: CartFooterMode): string {
  if (isPending) return 'กำลังส่ง…';
  return mode === 'retry' ? 'ลองส่งอีกครั้ง' : 'ส่งออเดอร์';
}

/** Total, then primary lg send (≥ 52 px) + danger "ทิ้งตะกร้า" (Builder's choice placement); cart·7: secondary lg "กลับไปคิวออเดอร์" only. */
export function CartFooter(props: Readonly<CartFooterProps>) {
  const { total, mode, canSend, isPending, onSend, onBackToQueue, onDiscard } = props;
  return (
    <View className="pt-3 pb-8 gap-3 border-t border-line">
      <View className="flex-row justify-between">
        <Text className="text-base font-sans-semibold text-text-body">รวม</Text>
        <Text testID="cart-total" className="text-lg font-sans-bold text-text-accent tabular-nums">
          {formatMoney(total)}
        </Text>
      </View>
      {mode === 'closed' ? (
        <Button testID="cart-back-to-queue" variant="secondary" size="lg" className="min-h-13" onPress={onBackToQueue}>
          <Button.Label className="text-base font-sans-bold">กลับไปคิวออเดอร์</Button.Label>
        </Button>
      ) : (
        <>
          <Button testID="cart-send" size="lg" isDisabled={!canSend} className="min-h-13 bg-accent" onPress={onSend}>
            <Button.Label className="text-base font-sans-bold text-text-on-accent">{sendLabel(isPending, mode)}</Button.Label>
          </Button>
          <Button testID="cart-discard" variant="danger" className="min-h-11" isDisabled={isPending} onPress={onDiscard}>
            <Button.Label className="font-sans-semibold">ทิ้งตะกร้า</Button.Label>
          </Button>
        </>
      )}
    </View>
  );
}
