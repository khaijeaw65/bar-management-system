import { useState } from 'react';
import type { OrderEntry } from '../../hooks/useOrderEntry';
import { sendAlertCopy } from '../../lib/order/send-copy';
import { CartSheet } from './CartSheet';
import { DiscardCartDialog } from './DiscardCartDialog';

export interface CartPanelProps {
  isOpen: boolean;
  seatLabel: string | null;
  entry: OrderEntry;
  /** Clears the cart and returns to the orders tab (cart·7 and "ทิ้งตะกร้า"). */
  onLeave: () => void;
  onClose: () => void;
}

/** The cart sheet plus its "ทิ้งตะกร้า" confirm (CD-14 cart·1–11) — keeps the route's JSX inside the limit. */
export function CartPanel({ isOpen, seatLabel, entry, onLeave, onClose }: Readonly<CartPanelProps>) {
  const [discardOpen, setDiscardOpen] = useState(false);
  const { cart } = entry;
  return (
    <>
      <CartSheet
        isOpen={isOpen}
        seatLabel={seatLabel}
        lines={cart.lines}
        total={cart.summary.total}
        locked={cart.locked}
        canSend={cart.sendable}
        isPending={entry.place.isPending}
        alert={sendAlertCopy(cart.state)}
        onQuantity={cart.setQuantity}
        onRemove={cart.remove}
        onSend={entry.place.send}
        onBackToQueue={onLeave}
        onDiscard={() => setDiscardOpen(true)}
        onClose={onClose}
      />
      <DiscardCartDialog
        isOpen={discardOpen}
        onStay={() => setDiscardOpen(false)}
        onDiscard={() => {
          setDiscardOpen(false);
          onLeave();
        }}
      />
    </>
  );
}
