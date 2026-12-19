import { Text, View } from 'react-native';
import { Button } from 'heroui-native';
import type { PublicEvent } from '@bar/contracts';
import { DoorCounter } from './DoorCounter';

/** The card on อื่นๆ when an event is on tonight (app·1). */
export function DoorShortcutCard({ event, onOpen }: Readonly<{ event: PublicEvent; onOpen: () => void }>) {
  return (
    <View className="gap-3 rounded-xl border border-line bg-surface-card p-4">
      <View className="flex-row items-center justify-between">
        <Text className="text-xs font-sans text-text-faint">คืนนี้มีงานขายตั๋ว</Text>
        <DoorCounter eventId={event.id} />
      </View>
      <Text className="text-lg font-sans-bold text-text-body">{`ตรวจตั๋ว · ${event.title}`}</Text>
      <Button variant="primary" className="min-h-[52px] rounded-xl" onPress={onOpen}>
        <Button.Label className="font-sans-semibold">เปิดกล้องตรวจตั๋ว</Button.Label>
      </Button>
    </View>
  );
}
