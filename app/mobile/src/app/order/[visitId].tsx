import { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import type { MenuItem } from '@bar/contracts';
import { useOrderMenu } from '../../hooks/useOrderMenu';
import { OrderHeader } from '../../components/order-entry/OrderHeader';
import { MenuList } from '../../components/order-entry/MenuList';

/** CD-14 J1: menu for one visit. The seat label rides in the route (`?seat=T3`) — no extra request. */
export default function OrderMenuScreen() {
  const { visitId, seat } = useLocalSearchParams<{ visitId: string; seat?: string }>();
  const router = useRouter();
  const menu = useOrderMenu();
  const [, setPicked] = useState<MenuItem | null>(null);
  return (
    <View className="flex-1 bg-bg-app pt-12">
      <OrderHeader seatLabel={seat ?? null} onBack={router.back} />
      <MenuList menu={menu} onPickItem={setPicked} />
    </View>
  );
}
