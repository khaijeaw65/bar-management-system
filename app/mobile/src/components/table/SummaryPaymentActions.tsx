import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Spinner } from 'heroui-native';
import type { Payment, TableSummary, VisitDetail } from '@bar/contracts';
import { useCanCreatePayment } from '../../hooks/useMyPermissions';
import { TABLES_KEY } from '../../hooks/useTables';
import { useVisit } from '../../hooks/useVisit';
import { getTables } from '../../lib/api/tables';
import { pendingPromptPayParts } from '../../lib/payments/pending-parts';
import { PartPicker } from './PartPicker';

const NO_PARTS = 'ไม่มียอดรอโอน — สร้าง QR ที่ POS';
const LOAD_FAILED = 'โหลดยอดไม่สำเร็จ — ลองอีกครั้ง';

/**
 * CD-29 U1 for a seat with `paymentPending`, in the sheet's bottom button group above "สั่งออเดอร์"
 * (`Screen.dc.html:37`): with `payments:create`, "สแกนสลิป" — its spinner runs while the visit loads and while a
 * tap waits for it. The chip is `SummaryPaymentChip` in the header. The sheet is an RN Modal, so messages are
 * inline Alerts, not Toasts (Rev 7).
 */
export function SummaryPaymentActions({ seat, onClose }: Readonly<{ seat: TableSummary; onClose: () => void }>) {
  const visitId = seat.currentVisit?.id ?? null;
  const canCreatePayment = useCanCreatePayment();
  const visit = useVisit(visitId);
  const queryClient = useQueryClient();
  const [parts, setParts] = useState<Payment[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const busy = loading || visit.isLoading;
  const guest = seat.currentVisit?.guestLabel ?? '';

  const goScan = (part: Payment) => {
    onClose();
    router.push(`/slip/${part.id}?visitId=${encodeURIComponent(part.visitId)}&seat=${encodeURIComponent(seat.label)}&guest=${encodeURIComponent(guest)}`);
  };

  const choose = (data: VisitDetail) => {
    const list = pendingPromptPayParts(data);
    if (list.length === 0) {
      setMessage(NO_PARTS);
      // prefetch: fetches even without a mounted tables observer and never rejects
      void queryClient.prefetchQuery({ queryKey: TABLES_KEY, queryFn: getTables, staleTime: 0 });
      return;
    }
    const [only] = list;
    if (list.length === 1 && only) goScan(only);
    else setParts(list);
  };

  const onScan = async () => {
    setMessage(null);
    if (visit.data) return choose(visit.data);
    setLoading(true);
    // cancelRefetch false: a tap during the sheet's own load waits for that request, no second GET
    const result = await visit.refetch({ cancelRefetch: false });
    setLoading(false);
    if (result.data) choose(result.data);
    else setMessage(LOAD_FAILED);
  };

  if (!canCreatePayment) return null;
  return (
    <View className="gap-2">
      {message ? (
        <Alert status="warning" className="w-full">
          <Alert.Content><Alert.Title className="text-sm font-sans">{message}</Alert.Title></Alert.Content>
        </Alert>
      ) : null}
      {parts ? <PartPicker parts={parts} onSelect={goScan} onCancel={() => setParts(null)} /> : null}
      {!parts ? (
        <Button
          testID="summary-slip"
          size="lg"
          variant="primary"
          isDisabled={loading}
          accessibilityState={{ busy, disabled: loading }}
          className="min-h-13 rounded-xl"
          onPress={() => {
            void onScan();
          }}
        >
          {busy ? <Spinner testID="summary-slip-spinner" size="sm" /> : null}
          <Button.Label className="font-sans-semibold">สแกนสลิป</Button.Label>
        </Button>
      ) : null}
    </View>
  );
}
