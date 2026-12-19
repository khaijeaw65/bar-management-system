import { Pressable, Text, View } from 'react-native';
import { Chip } from 'heroui-native';
import type { PublicEvent } from '@bar/contracts';
import { bangkokClock, bangkokShortDate } from '../../lib/door/bangkok';

interface DoorEventRowProps {
  event: PublicEvent;
  /** `undefined` while the summary has not answered (or failed): "ขาย — ใบ". */
  sold: number | undefined;
  tonight: boolean;
  onPress: () => void;
}

/** One event on the pick list (app·2): title, "ส. 12 ธ.ค. · 20:00 · ขาย 80 ใบ", badge คืนนี้ / ยังไม่ถึง. */
export function DoorEventRow({ event, sold, tonight, onPress }: Readonly<DoorEventRowProps>) {
  const line = `${bangkokShortDate(event.startsAt)} · ${bangkokClock(event.startsAt)} · ขาย ${sold ?? '—'} ใบ`;
  return (
    <Pressable
      accessibilityRole="button"
      className="min-h-16 flex-row items-center gap-3 rounded-xl border border-line bg-surface-card p-4"
      onPress={onPress}
    >
      <View className="flex-1 gap-1">
        <Text className="text-base font-sans-semibold text-text-body">{event.title}</Text>
        <Text className="text-xs font-sans text-text-muted">{line}</Text>
      </View>
      <Chip className={tonight ? 'bg-success-bg' : 'bg-status-neutral-bg'}>
        <Chip.Label className={tonight ? 'text-success-fg' : 'text-status-neutral-fg'}>
          {tonight ? 'คืนนี้' : 'ยังไม่ถึง'}
        </Chip.Label>
      </Chip>
    </Pressable>
  );
}
