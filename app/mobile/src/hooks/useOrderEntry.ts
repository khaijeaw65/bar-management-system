import { useMemo } from 'react';
import { useToast } from 'heroui-native';
import type { NewCartLine } from '../lib/order/cart';
import { useVisitCart, type VisitCart } from '../lib/order/cart-store';
import { usePlaceOrder, type PlaceOrder, type SentOrder } from './usePlaceOrder';

export interface OrderEntry {
  cart: VisitCart;
  /** "สั่งโดย" chips: names already used in this visit's cart, first use first. */
  names: string[];
  /** itemId → quantity in the cart, for the row badge. */
  counts: Record<string, number>;
  addLine: (line: NewCartLine) => void;
  place: PlaceOrder;
}

/** Cart for one visit, the add feedback (CD-14 menu·5 Toast) and the send (BRIEF-075). */
export function useOrderEntry(visitId: string, onSent?: (sent: SentOrder) => void): OrderEntry {
  const cart = useVisitCart(visitId);
  const place = usePlaceOrder(visitId, onSent);
  const { toast } = useToast();
  const { names, counts } = useMemo(() => {
    const byItem: Record<string, number> = {};
    const used: string[] = [];
    for (const line of [...cart.lines].reverse()) {
      byItem[line.itemId] = (byItem[line.itemId] ?? 0) + line.quantity;
      if (line.orderedByName && !used.includes(line.orderedByName)) used.push(line.orderedByName);
    }
    return { names: used, counts: byItem };
  }, [cart.lines]);
  const addLine = (line: NewCartLine) => {
    // Locked while sending / after an ambiguous failure (C5): the store ignores the add, so no "added" Toast either.
    if (cart.locked) return;
    cart.add(line);
    toast.show({
      variant: 'success',
      label: `เพิ่ม ${line.itemName} ×${line.quantity} แล้ว`,
      description: line.orderedByName ? `สั่งโดย ${line.orderedByName} · แก้ได้ในตะกร้า` : undefined,
    });
  };
  return { cart, names, counts, addLine, place };
}
