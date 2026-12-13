import { Text, View } from 'react-native';
import { Button } from 'heroui-native';
import { formatMoney } from '../../lib/order/money';

export interface CartBarProps {
  count: number;
  total: string;
  /** The cart holds any line, void lines included — they stay reachable to remove (cart·5 / ·9). */
  hasLines: boolean;
  hidden: boolean;
  onOpen: () => void;
}

/**
 * Sticky cart bar — hidden while the cart has no lines or while the keyboard is open (CD-14 §9).
 * Opaque --bg-app: --surface-bar is the same colour at 90 % for a blurred bar; with no blur (§8) rows showed through (B6 O1).
 */
export function CartBar({ count, total, hasLines, hidden, onOpen }: Readonly<CartBarProps>) {
  if (!hasLines || hidden) return null;
  return (
    <View
      testID="cart-bar"
      className="absolute left-0 right-0 bottom-0 px-4 pt-3 pb-8 flex-row items-center gap-3 bg-bg-app border-t border-line"
    >
      <Text className="flex-1 text-base font-sans-bold text-text-body tabular-nums">{`ตะกร้า ${count} รายการ · ${formatMoney(total)}`}</Text>
      <Button size="lg" className="min-h-13 bg-accent" onPress={onOpen}>
        <Button.Label className="font-sans-bold text-text-on-accent">ดูตะกร้า</Button.Label>
      </Button>
    </View>
  );
}
