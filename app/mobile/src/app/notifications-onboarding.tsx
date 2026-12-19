import { useState } from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button, Spinner } from 'heroui-native';
import { enablePush, skipPush } from '../lib/push/push';

/** First run after login (CD-08 notifications·a): asks the OS permission only when the staff taps เปิด. */
export default function NotificationsOnboarding() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  const finish = async (action: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await action();
    } finally {
      setBusy(false);
      router.replace('/(tabs)/orders');
    }
  };

  return (
    <View className="flex-1 bg-bg-app p-6 justify-center gap-6">
      <View className="items-center gap-4">
        <Text className="text-2xl font-sans-bold text-text-body text-center">เปิดการแจ้งเตือน</Text>
        <Text className="text-base font-sans text-text-muted text-center">
          รับแจ้งเมื่อมีออเดอร์ใหม่หรือลูกค้าเรียกพนักงาน แม้ไม่ได้เปิดแอป
        </Text>
      </View>
      <View className="gap-3">
        <Button
          testID="push-enable"
          className="w-full rounded-xl items-center justify-center min-h-[52px]"
          isDisabled={busy}
          onPress={() => finish(enablePush)}
        >
          {busy ? <Spinner size="sm" /> : <Button.Label className="text-base font-sans-semibold">เปิดการแจ้งเตือน</Button.Label>}
        </Button>
        <Button
          testID="push-later"
          className="w-full bg-surface-raised border border-line rounded-xl items-center justify-center min-h-[52px]"
          isDisabled={busy}
          onPress={() => finish(skipPush)}
        >
          <Button.Label className="text-base font-sans-semibold text-text-body">ไว้ทีหลัง</Button.Label>
        </Button>
      </View>
    </View>
  );
}
