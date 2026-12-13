import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HeroUINativeProvider } from 'heroui-native';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import {
  useFonts,
  NotoSansThai_400Regular,
  NotoSansThai_600SemiBold,
  NotoSansThai_700Bold,
} from '@expo-google-fonts/noto-sans-thai';
import { AuthGate } from '../components/auth/AuthGate';
import { CartProvider } from '../lib/order/cart-store';
import '../global.css';

/**
 * Toasts start below the screen header so they never cover its back button (BRIEF-074 B6 O5b).
 * HeroUI's custom top inset replaces (not adds to) safe area + 12, so it is the full offset:
 * screen top padding pt-12 (48) + header row (48) + 8 gap.
 */
const TOAST_TOP = 104;

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
    },
  },
});

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    NotoSansThai_400Regular,
    NotoSansThai_600SemiBold,
    NotoSansThai_700Bold,
  });

  if (!fontsLoaded) {
    return null;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <HeroUINativeProvider config={{ toast: { insets: { top: TOAST_TOP } } }}>
        <StatusBar style="auto" />
        <QueryClientProvider client={queryClient}>
          <CartProvider>
            <AuthGate />
          </CartProvider>
        </QueryClientProvider>
      </HeroUINativeProvider>
    </GestureHandlerRootView>
  );
}
