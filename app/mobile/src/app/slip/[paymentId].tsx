import { useEffect } from 'react';
import { BackHandler, Pressable, Text, View } from 'react-native';
import { Stack, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { SlipScanBody } from '../../components/payment/SlipScanBody';
import { SlipSuccess } from '../../components/payment/SlipSuccess';
import { useSlipPermission } from '../../hooks/useSlipPermission';
import { useSlipScanner } from '../../hooks/useSlipScanner';
import { useVisit } from '../../hooks/useVisit';
import { formatMoney } from '../../lib/order/money';
import { pendingPromptPayParts, pendingPromptPayTotal } from '../../lib/payments/pending-parts';
import type { SlipAction } from '../../lib/payments/slip-copy';

const TABLES_ROUTE = '/(tabs)/tables';

type SlipParams = { paymentId: string; visitId: string; seat: string; guest?: string };

/** CD-29 scanner: QR (or photo) → one `verify-slip` call → confirmed / rejected. Manual confirm stays on the POS. */
export default function SlipScannerScreen() {
  const { paymentId = '', visitId = '', seat = '', guest } = useLocalSearchParams<SlipParams>();
  const router = useRouter();
  const navigation = useNavigation();
  const permission = useSlipPermission();
  const visit = useVisit(visitId);
  const scanner = useSlipScanner(paymentId, visitId);
  const { phase, checking } = scanner;
  const part = visit.data?.payments.flatMap((attempt) => attempt.parts).find((item) => item.id === paymentId);

  // U3: no way out while the bank check runs (header back, system back, back gesture).
  useEffect(() => {
    const hardware = BackHandler.addEventListener('hardwareBackPress', () => checking);
    const remove = navigation.addListener('beforeRemove', (event) => {
      if (checking) event.preventDefault();
    });
    return () => {
      hardware.remove();
      remove();
    };
  }, [navigation, checking]);

  const toTables = () => router.dismissTo(TABLES_ROUTE);
  const onAction = (action: SlipAction) => {
    if (action === 'back') toTables();
    else if (action === 'retry') scanner.retry();
    else {
      if (action === 'photo') scanner.setMode('photo');
      scanner.release();
    }
  };

  const rest = visit.data && phase.kind === 'done'
    ? pendingPromptPayParts(visit.data).filter((item) => item.id !== phase.part.id)
    : [];
  const remaining = rest.length > 0 ? { count: rest.length, amount: pendingPromptPayTotal(rest) } : null;

  return (
    <View className="flex-1 bg-bg-app px-4 pt-12 pb-6 gap-3">
      <Stack.Screen options={{ gestureEnabled: !checking }} />
      <View className="flex-row items-center gap-3">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="ย้อนกลับ"
          accessibilityState={{ disabled: checking }}
          disabled={checking}
          className="min-h-11 min-w-11 items-center justify-center"
          onPress={() => router.back()}
        >
          <Text className="text-xl text-text-body">‹</Text>
        </Pressable>
        <Text className="flex-1 text-base font-sans-semibold text-text-body" numberOfLines={1}>
          {`สแกนสลิป — ${seat}${guest ? ` · ${guest}` : ''}`}
        </Text>
      </View>
      {part && phase.kind !== 'done' ? (
        <Text className="text-2xl font-sans-semibold text-text-body">{formatMoney(part.amount)}</Text>
      ) : null}
      {phase.kind === 'done' ? (
        <SlipSuccess part={phase.part} seat={seat} remaining={remaining} onBack={toTables} />
      ) : (
        <SlipScanBody permission={permission} scanner={scanner} onAction={onAction} />
      )}
    </View>
  );
}
