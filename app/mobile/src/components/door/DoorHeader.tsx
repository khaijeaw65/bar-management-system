import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';

/** Icon-only back + title for the door screens (P-2). */
export function DoorHeader({ title }: Readonly<{ title: string }>) {
  const router = useRouter();
  return (
    <View className="flex-row items-center gap-2 pt-12 pb-3">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="ย้อนกลับ"
        className="min-h-11 min-w-11 items-center justify-center"
        onPress={() => router.back()}
      >
        <Text className="text-xl text-text-body">‹</Text>
      </Pressable>
      <Text className="flex-1 text-base font-sans-semibold text-text-body" numberOfLines={1}>
        {title}
      </Text>
    </View>
  );
}
