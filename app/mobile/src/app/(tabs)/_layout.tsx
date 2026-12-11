import { Tabs } from 'expo-router';
import { ClipboardList, Menu } from 'lucide-react-native';
import { useCSSVariable } from 'uniwind';
import { useStaffRealtime } from '../../hooks/useStaffRealtime';
import { useChangeNotices } from '../../hooks/useChangeNotices';
import { clearUnseenOrders, useNewOrders } from '../../lib/realtime/new-orders';

function asColor(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

export default function TabsLayout() {
  const bg = asColor(useCSSVariable('--surface-overlay'));
  const border = asColor(useCSSVariable('--line'));
  const activeTint = asColor(useCSSVariable('--accent'));
  const inactiveTint = asColor(useCSSVariable('--text-muted'));
  useStaffRealtime();
  useChangeNotices();
  const { unseen } = useNewOrders();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: bg,
          borderTopColor: border,
          borderTopWidth: 1,
        },
        tabBarActiveTintColor: activeTint,
        tabBarInactiveTintColor: inactiveTint,
      }}
    >
      <Tabs.Screen
        name="orders"
        listeners={{ focus: clearUnseenOrders, tabPress: clearUnseenOrders }}
        options={{
          title: 'ออเดอร์',
          tabBarBadge: unseen > 0 ? unseen : undefined,
          tabBarIcon: ({ color, size }) => <ClipboardList color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="more"
        options={{
          title: 'อื่นๆ',
          tabBarIcon: ({ color, size }) => <Menu color={color} size={size} />,
        }}
      />
    </Tabs>
  );
}
