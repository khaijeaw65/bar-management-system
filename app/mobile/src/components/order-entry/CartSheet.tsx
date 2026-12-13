import { View } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import { BottomSheet } from 'heroui-native';
import type { CartLine } from '../../lib/order/cart';
import type { SendAlertCopy } from '../../lib/order/send-copy';
import { CartFooter, type CartFooterMode } from './CartFooter';
import { CartLineRow } from './CartLineRow';
import { SendAlert } from './SendAlert';

export interface CartSheetProps {
  isOpen: boolean;
  seatLabel: string | null;
  lines: CartLine[];
  total: string;
  locked: boolean;
  canSend: boolean;
  isPending: boolean;
  alert: SendAlertCopy | null;
  onQuantity: (id: string, quantity: number) => void;
  onRemove: (id: string) => void;
  onSend: () => void;
  onBackToQueue: () => void;
  onDiscard: () => void;
  onClose: () => void;
}

function footerMode(alert: SendAlertCopy | null): CartFooterMode {
  if (alert?.action?.kind === 'retry') return 'retry';
  return alert?.action?.kind === 'back' ? 'closed' : 'send';
}

/** CD-14 cart·1–11. Lines arrive newest-first; data comes in as props (HeroUI portal sits above the providers). */
export function CartSheet(props: Readonly<CartSheetProps>) {
  const { isOpen, seatLabel, lines, locked, alert, onQuantity, onRemove, onSend, onClose } = props;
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
            <View testID="cart-sheet" className="flex-1 px-4 gap-2">
              <BottomSheet.Title className="text-lg font-sans-bold text-text-body pb-2">
                {seatLabel ? `ตะกร้า · ${seatLabel}` : 'ตะกร้า'}
              </BottomSheet.Title>
              {alert && <SendAlert copy={alert} />}
              <ScrollView className="flex-1">
                {lines.map((line) => (
                  <CartLineRow key={line.id} line={line} locked={locked} onQuantity={onQuantity} onRemove={onRemove} />
                ))}
              </ScrollView>
              <CartFooter
                total={props.total}
                canSend={props.canSend}
                mode={footerMode(alert)}
                isPending={props.isPending}
                onSend={onSend}
                onBackToQueue={props.onBackToQueue}
                onDiscard={props.onDiscard}
              />
            </View>
          )}
        </BottomSheet.Content>
      </BottomSheet.Portal>
    </BottomSheet>
  );
}
