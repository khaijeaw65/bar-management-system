import { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import type { MenuItem } from '@bar/contracts';
import { useOrderMenu } from '../../hooks/useOrderMenu';
import { useOrderEntry } from '../../hooks/useOrderEntry';
import { useKeyboardVisible } from '../../hooks/useKeyboardVisible';
import { OrderHeader } from '../../components/order-entry/OrderHeader';
import { MenuList } from '../../components/order-entry/MenuList';
import { ItemSheet } from '../../components/order-entry/ItemSheet';
import { CartBar } from '../../components/order-entry/CartBar';
import { CartSheet } from '../../components/order-entry/CartSheet';

/**
 * CD-14 J1: menu for one visit. The seat label rides in the route (`?seat=T3`) — no extra request.
 * Sheets get cart data as props: HeroUI portals render above CartProvider, so they cannot read its context.
 * Both sheets stay mounted: HeroUI only slides a sheet in when isOpen flips false → true.
 */
export default function OrderMenuScreen() {
  const { visitId, seat } = useLocalSearchParams<{ visitId: string; seat?: string }>();
  const router = useRouter();
  const menu = useOrderMenu();
  const entry = useOrderEntry(visitId);
  const keyboardOpen = useKeyboardVisible();
  const [picked, setPicked] = useState<MenuItem | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const seatLabel = seat ?? null;
  return (
    <View className="flex-1 bg-bg-app pt-12">
      <OrderHeader seatLabel={seatLabel} onBack={router.back} />
      <MenuList menu={menu} cartCounts={entry.counts} onPickItem={setPicked} />
      <CartBar
        count={entry.cart.summary.count}
        total={entry.cart.summary.total}
        hidden={keyboardOpen}
        onOpen={() => setCartOpen(true)}
      />
      <ItemSheet
        item={picked}
        names={entry.names}
        onAdd={(line) => {
          entry.addLine(line);
          setPicked(null);
        }}
        onClose={() => setPicked(null)}
      />
      <CartSheet
        isOpen={cartOpen}
        seatLabel={seatLabel}
        lines={entry.cart.lines}
        total={entry.cart.summary.total}
        onQuantity={entry.cart.setQuantity}
        onRemove={entry.cart.remove}
        onClose={() => setCartOpen(false)}
      />
    </View>
  );
}
