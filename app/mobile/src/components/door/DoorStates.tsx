import { Text, View } from 'react-native';
import { Alert, Button, Spinner } from 'heroui-native';
import { DoorHeader } from './DoorHeader';

/** Loading, load-failed and not-found shells for the door screens (P-2): header kept so back always works. */
export function DoorSpinner() {
  return (
    <View testID="door-events-loading" className="flex-1 items-center justify-center">
      <Spinner />
    </View>
  );
}

export function DoorLoadError({ onRetry }: Readonly<{ onRetry: () => void }>) {
  return (
    <View className="flex-1 items-center justify-center gap-4 px-6">
      <Alert status="danger" className="w-full">
        <Alert.Content>
          <Alert.Title className="text-sm font-sans">โหลดรายการงานไม่สำเร็จ</Alert.Title>
        </Alert.Content>
      </Alert>
      <Button variant="secondary" className="min-h-11 rounded-xl px-6" onPress={onRetry}>
        <Button.Label className="font-sans-semibold">ลองอีกครั้ง</Button.Label>
      </Button>
    </View>
  );
}

export function DoorNotFound() {
  return (
    <View className="flex-1 bg-bg-app px-4">
      <DoorHeader title="ตรวจตั๋ว" />
      <View className="flex-1 items-center justify-center">
        <Text className="text-base font-sans-semibold text-text-body">ไม่พบงานนี้</Text>
      </View>
    </View>
  );
}
