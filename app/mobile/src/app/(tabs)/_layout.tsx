import type { ColorValue } from 'react-native';
import { Tabs } from 'expo-router';
import { ClipboardList, LayoutGrid, Menu } from 'lucide-react-native';
import { useCSSVariable } from 'uniwind';
import { useStaffRealtime } from '../../hooks/useStaffRealtime';
import { useChangeNotices } from '../../hooks/useChangeNotices';
import { useMyPermissions } from '../../hooks/useMyPermissions';
import { useStaffCallToasts } from '../../hooks/useStaffCallToasts';
import { clearUnseenOrders, useNewOrders } from '../../lib/realtime/new-orders';

interface TabIconProps {
  color: ColorValue;
  size: number;
}

// Module-level so React does not see a new component type on every render (Sonar S6478).
const ordersIcon = ({ color, size }: TabIconProps) => <ClipboardList color={color} size={size} />;
const tablesIcon = ({ color, size }: TabIconProps) => <LayoutGrid color={color} size={size} />;
const moreIcon = ({ color, size }: TabIconProps) => <Menu color={color} size={size} />;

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
          tabBarIcon: ordersIcon,
        }}
      />
      <Tabs.Screen
        name="tables"
        options={{
          title: 'โต๊ะ',
          // Without tables:read the tab is not in the bar at all (AC-1).
          href: canReadTables ? undefined : null,
          tabBarIcon: tablesIcon,
        }}
      />
      <Tabs.Screen
        name="more"
        options={{
          title: 'อื่นๆ',
          tabBarIcon: moreIcon,
        }}
      />
    </Tabs>
  );
}
