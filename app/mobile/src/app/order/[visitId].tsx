import { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import type { MenuItem } from '@bar/contracts';
import { useOrderMenu } from '../../hooks/useOrderMenu';
import { useMenuLive } from '../../hooks/useMenuLive';
import { useOrderEntry } from '../../hooks/useOrderEntry';
import { ORDERS_TAB, useOrderSent } from '../../hooks/useOrderSent';
import { useKeyboardVisible } from '../../hooks/useKeyboardVisible';
import { OrderHeader } from '../../components/order-entry/OrderHeader';
import { MenuList } from '../../components/order-entry/MenuList';
import { ItemSheet } from '../../components/order-entry/ItemSheet';
import { CartBar } from '../../components/order-entry/CartBar';
import { CartPanel } from '../../components/order-entry/CartPanel';

/**
 * CD-14 J1: menu for one visit. The seat label rides in the route (`?seat=T3`) — no extra request.
 * Sheets get cart data as props: HeroUI portals render above CartProvider, so they cannot read its context.
 * Both sheets stay mounted: HeroUI only slides a sheet in when isOpen flips false → true.
 */
export default function OrderMenuScreen() {
  const { visitId, seat } = useLocalSearchParams<{ visitId: string; seat?: string }>();
  const router = useRouter();
  const menu = useOrderMenu();
  const seatLabel = seat ?? null;
  const entry = useOrderEntry(visitId, useOrderSent(seatLabel));
  const keyboardOpen = useKeyboardVisible();
  const [picked, setPicked] = useState<MenuItem | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const { cart } = entry;
  useMenuLive(menu.items, cart);
  const clearAndGoToQueue = () => {
    cart.dispatch({ type: 'reset' });
    router.dismissTo(ORDERS_TAB);
  };
  return (
    <View className="flex-1 bg-bg-app pt-12">
      <OrderHeader seatLabel={seatLabel} onBack={router.back} />
      <MenuList menu={menu} cartCounts={entry.counts} onPickItem={setPicked} />
      <CartBar
        count={cart.summary.count}
        total={cart.summary.total}
        hasLines={cart.lines.length > 0}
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
      <CartPanel
        isOpen={cartOpen}
        seatLabel={seatLabel}
        entry={entry}
        onLeave={clearAndGoToQueue}
        onClose={() => setCartOpen(false)}
      />
    </View>
  );
}
