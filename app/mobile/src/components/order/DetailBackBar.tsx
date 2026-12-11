import { View } from 'react-native';
import { Button } from 'heroui-native';
import { router } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { useCSSVariable } from 'uniwind';

/** Fixed back bar over ticket detail (detail·1): returns to the queue. */
export function DetailBackBar() {
  const color = useCSSVariable('--text-body');
  return (
    <View className="pt-12 px-2 pb-2 bg-bg-app border-b border-line">
      <Button testID="detail-back" variant="ghost" className="self-start min-h-[44px]" onPress={() => router.back()}>
        <ChevronLeft size={20} color={typeof color === 'string' ? color : undefined} />
        <Button.Label className="font-semibold font-sans">ออเดอร์</Button.Label>
      </Button>
    </View>
  );
}
