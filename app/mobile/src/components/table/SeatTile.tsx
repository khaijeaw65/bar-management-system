import { Pressable, Text } from 'react-native';
import { cn } from 'heroui-native';

export interface SeatTileProps {
  label: string;
  /** null = free seat. */
  visitId: string | null;
  /** Free seats are locked until opening a seat ships (BRIEF-076) — CD-14 seat-sheet·3. */
  onPressSeated: (visitId: string, label: string) => void;
}

/** CD-08 R4 compact seat tile (72 px), reused by the table summary (BRIEF-062). */
export function SeatTile({ label, visitId, onPressSeated }: Readonly<SeatTileProps>) {
  const seated = visitId !== null;
  return (
    <Pressable
      testID={`seat-tile-${label}`}
      disabled={!seated}
      accessibilityRole="button"
      accessibilityState={{ disabled: !seated }}
      onPress={() => {
        if (visitId) onPressSeated(visitId, label);
      }}
      className={cn(
        'flex-1 h-18 rounded-xl border items-center justify-center gap-0.5',
        seated ? 'bg-surface-card border-line-accent' : 'bg-bg-sunken border-line',
      )}
    >
      <Text className={cn('text-lg font-bold font-sans', seated ? 'text-text-body' : 'text-text-faint')}>{label}</Text>
      <Text className={cn('text-xs font-sans', seated ? 'text-text-accent' : 'text-text-faint')}>
        {seated ? 'มีแขก' : 'ให้ POS เปิด'}
      </Text>
    </Pressable>
  );
}
