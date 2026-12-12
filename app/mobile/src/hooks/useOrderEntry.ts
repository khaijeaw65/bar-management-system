import { useMemo } from 'react';
import { useToast } from 'heroui-native';
import type { NewCartLine } from '../lib/order/cart';
import { useVisitCart, type VisitCart } from '../lib/order/cart-store';

export interface OrderEntry {
  cart: VisitCart;
  /** "สั่งโดย" chips: names already used in this visit's cart, first use first. */
  names: string[];
  /** itemId → quantity in the cart, for the row badge. */
  counts: Record<string, number>;
  addLine: (line: NewCartLine) => void;
}

/** Cart for one visit plus the add feedback (CD-14 menu·5 Toast). */
export function useOrderEntry(visitId: string): OrderEntry {
  const cart = useVisitCart(visitId);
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
    cart.add(line);
    toast.show({
      variant: 'success',
      label: `เพิ่ม ${line.itemName} ×${line.quantity} แล้ว`,
      description: line.orderedByName ? `สั่งโดย ${line.orderedByName} · แก้ได้ในตะกร้า` : undefined,
    });
  };
  return { cart, names, counts, addLine };
}
