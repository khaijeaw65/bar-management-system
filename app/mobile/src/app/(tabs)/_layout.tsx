import { Tabs } from 'expo-router';
import { ClipboardList, LayoutGrid, Menu } from 'lucide-react-native';
import { useCSSVariable } from 'uniwind';
import { useStaffRealtime } from '../../hooks/useStaffRealtime';
import { useMyPermissions } from '../../hooks/useMyPermissions';
import { useStaffCallToasts } from '../../hooks/useStaffCallToasts';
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
  const { canReadTables } = useMyPermissions();
  useStaffCallToasts(canReadTables);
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
        name="tables"
        options={{
          title: 'โต๊ะ',
          // Without tables:read the tab is not in the bar at all (AC-1).
          href: canReadTables ? undefined : null,
          tabBarIcon: ({ color, size }) => <LayoutGrid color={color} size={size} />,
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
