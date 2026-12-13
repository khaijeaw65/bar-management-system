import { Linking, Text, View } from 'react-native';
import { Button } from 'heroui-native';

/** CD-29 scanner·4: camera permission denied — open Settings, or confirm at the POS. */
export function SlipPermissionDenied() {
  return (
    <View className="gap-4 items-center mt-12">
      <Text className="text-base font-sans-semibold text-text-body">ไม่ได้รับสิทธิ์ใช้กล้อง</Text>
      <Text className="text-sm font-sans text-text-muted text-center">
        เปิดสิทธิ์กล้องให้แอปในการตั้งค่า แล้วกลับมาที่หน้านี้
      </Text>
      <Button
        size="lg"
        variant="primary"
        onPress={() => {
          void Linking.openSettings();
        }}
      >
        <Button.Label className="font-sans-semibold">เปิดการตั้งค่า</Button.Label>
      </Button>
      <Text className="text-sm font-sans text-text-muted">หรือยืนยันที่ POS</Text>
    </View>
  );
}
