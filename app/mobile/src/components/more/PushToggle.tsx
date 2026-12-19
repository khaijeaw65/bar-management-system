import { Text } from 'react-native';
import { Button } from 'heroui-native';
import { usePushToggle } from '../../hooks/usePushToggle';

/** CD-08 อื่นๆ › การแจ้งเตือน "เปิดอยู่ / ปิดอยู่". Rendered only where push exists (not in mocks mode). */
export function PushToggle() {
  const { on, busy, toggle } = usePushToggle();
  if (on === null) return null;
  return (
    <Button
      testID="push-toggle"
      className="w-full bg-surface-card border border-line rounded-xl flex-row justify-between items-center px-4 min-h-[52px]"
      isDisabled={busy}
      onPress={toggle}
    >
      <Button.Label className="text-base font-sans text-text-body">การแจ้งเตือน</Button.Label>
      <Text className="text-base font-sans-semibold text-text-muted">{on ? 'เปิดอยู่' : 'ปิดอยู่'}</Text>
    </Button>
  );
}
