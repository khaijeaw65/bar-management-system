import { useEffect } from 'react';
import { BackHandler, Linking, Pressable, Text, View } from 'react-native';
import { Stack, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { Button } from 'heroui-native';
import { SlipCamera } from '../../components/payment/SlipCamera';
import { SlipResult } from '../../components/payment/SlipResult';
import { SlipSuccess } from '../../components/payment/SlipSuccess';
import { useSlipPermission } from '../../hooks/useSlipPermission';
import { useSlipScanner } from '../../hooks/useSlipScanner';
import { useVisit } from '../../hooks/useVisit';
import { formatMoney } from '../../lib/order/money';
import { pendingPromptPayParts, pendingPromptPayTotal } from '../../lib/payments/pending-parts';
import type { SlipAction } from '../../lib/payments/slip-copy';

const TABLES_ROUTE = '/(tabs)/tables';

/** CD-29 scanner: QR (or photo) → one `verify-slip` call → confirmed / rejected. Manual confirm stays on the POS. */
export default function SlipScannerScreen() {
  const { paymentId = '', visitId = '', seat = '', guest } = useLocalSearchParams<{ paymentId: string; visitId: string; seat: string; guest?: string }>();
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
    return () => { hardware.remove(); remove(); };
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

  let body;
  if (phase.kind === 'done') {
    const rest = visit.data ? pendingPromptPayParts(visit.data).filter((item) => item.id !== phase.part.id) : [];
    body = <SlipSuccess part={phase.part} seat={seat} remaining={rest.length > 0 ? { count: rest.length, amount: pendingPromptPayTotal(rest) } : null} onBack={toTables} />;
  } else if (!permission.loading && !permission.granted) {
    body = (
      <View className="gap-4 items-center mt-12">
        <Text className="text-base font-sans-semibold text-text-body">ไม่ได้รับสิทธิ์ใช้กล้อง</Text>
        <Text className="text-sm font-sans text-text-muted text-center">เปิดสิทธิ์กล้องให้แอปในการตั้งค่า แล้วกลับมาที่หน้านี้</Text>
        <Button size="lg" variant="primary" onPress={() => { void Linking.openSettings(); }}><Button.Label className="font-sans-semibold">เปิดการตั้งค่า</Button.Label></Button>
        <Text className="text-sm font-sans text-text-muted">หรือยืนยันที่ POS</Text>
      </View>
    );
  } else if (phase.kind === 'result' && phase.outcome.kind === 'panel') {
    body = <SlipResult outcome={phase.outcome} onAction={onAction} />;
  } else {
    body = (
      <View className="gap-3">
        <SlipCamera mode={scanner.mode} checking={checking} onModeChange={scanner.setMode} onPayload={(payload) => { void scanner.send({ payload }); }} onImage={(image) => { void scanner.send({ image }); }} onCaptureError={scanner.captureFailed} />
        {phase.kind === 'checking' ? (
          <View className="gap-1 items-center">
            <Text className="text-sm font-sans text-text-body">{phase.source === 'qr' ? 'อ่าน QR แล้ว' : 'ส่งรูปสลิปแล้ว'}</Text>
            <Text className="text-sm font-sans text-text-muted">กำลังตรวจสลิป…</Text>
          </View>
        ) : null}
        {phase.kind === 'result' ? <SlipResult outcome={phase.outcome} onAction={onAction} /> : null}
      </View>
    );
  }

  return (
    <View className="flex-1 bg-bg-app px-4 pt-12 pb-6 gap-3">
      <Stack.Screen options={{ gestureEnabled: !checking }} />
      <View className="flex-row items-center gap-3">
        <Pressable accessibilityRole="button" accessibilityLabel="ย้อนกลับ" accessibilityState={{ disabled: checking }} disabled={checking} className="min-h-11 min-w-11 items-center justify-center" onPress={() => router.back()}>
          <Text className="text-xl text-text-body">‹</Text>
        </Pressable>
        <Text className="flex-1 text-base font-sans-semibold text-text-body" numberOfLines={1}>{`สแกนสลิป — ${seat}${guest ? ` · ${guest}` : ''}`}</Text>
      </View>
      {part && phase.kind !== 'done' ? <Text className="text-2xl font-sans-semibold text-text-body">{formatMoney(part.amount)}</Text> : null}
      {body}
    </View>
  );
}
