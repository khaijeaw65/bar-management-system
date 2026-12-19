import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button } from 'heroui-native';
import { DoorHeader } from './DoorHeader';

/** AC 11: no `ticket:check_in` — the body alone, for screens that already show their header. */
export function DoorDeniedBody() {
  const router = useRouter();
  return (
      <View className="flex-1 justify-center gap-4">
        <Text className="text-xl font-sans-bold text-text-body">คุณยังตรวจตั๋วไม่ได้</Text>
        <Text className="text-sm font-sans text-text-muted">
          ต้องใช้สิทธิ์ ตรวจตั๋ว (ticket:check_in) · มีเฉพาะพนักงานที่ได้รับมอบหมายและผู้จัดการ · บอกผู้จัดการให้เพิ่มสิทธิ์ แล้วเปิดแอปใหม่
        </Text>
        <Button variant="primary" className="min-h-[52px] rounded-xl" onPress={() => router.replace('/(tabs)/more')}>
          <Button.Label className="font-sans-semibold">กลับไปหน้าอื่นๆ</Button.Label>
        </Button>
      </View>
  );
}

export function DoorDenied() {
  return (
    <View className="flex-1 bg-bg-app px-4 pb-6">
      <DoorHeader title="ตรวจตั๋ว" />
      <DoorDeniedBody />
    </View>
  );
}
