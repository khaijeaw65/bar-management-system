import { Text, View } from 'react-native';
import { Spinner } from 'heroui-native';
import type { SlipMode } from '../../hooks/useSlipScanner';

/** CD-29 scanner·5 / ·6 (`Screen.dc.html:54`): what was sent, a spinner, and why the staff member must wait here. */
export function SlipChecking({ source }: Readonly<{ source: SlipMode }>) {
  return (
    <View
      testID="slip-checking"
      accessibilityLiveRegion="polite"
      className="gap-3 items-center rounded-2xl bg-surface-overlay border border-line px-5 py-6"
    >
      <Text className="text-sm font-sans text-success">{source === 'qr' ? 'อ่าน QR แล้ว' : 'ส่งรูปสลิปแล้ว'}</Text>
      <Spinner size="lg" accessibilityLabel="กำลังตรวจสลิป" />
      <Text className="text-base font-sans-semibold text-text-body">กำลังตรวจสลิป…</Text>
      <Text className="text-sm font-sans text-text-muted text-center">ตรวจกับธนาคาร — รอสักครู่ อย่าออกจากหน้านี้</Text>
    </View>
  );
}
