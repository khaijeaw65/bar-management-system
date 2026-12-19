import { View } from 'react-native';
import { Alert, Button } from 'heroui-native';

/** app·9: the camera is refused for good — type the code instead. */
export function CameraDenied({ onType }: Readonly<{ onType: () => void }>) {
  return (
    <View className="flex-1 justify-center gap-4">
      <Alert status="warning" className="w-full">
        <Alert.Content>
          <Alert.Title className="text-sm font-sans-semibold">แอปยังไม่ได้รับสิทธิ์ใช้กล้อง</Alert.Title>
          <Alert.Description className="text-xs font-sans">เปิดสิทธิ์กล้องในการตั้งค่าเครื่อง หรือพิมพ์รหัสแทน</Alert.Description>
        </Alert.Content>
      </Alert>
      <Button variant="primary" className="min-h-[52px] rounded-xl" onPress={onType}>
        <Button.Label className="font-sans-semibold">พิมพ์รหัสแทน</Button.Label>
      </Button>
    </View>
  );
}
