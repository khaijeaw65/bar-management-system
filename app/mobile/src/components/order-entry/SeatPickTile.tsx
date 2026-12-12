import { Pressable, Text } from 'react-native';
import { cn } from 'heroui-native';

export interface SeatPickTileProps {
  label: string;
  /** null = free seat. */
  visitId: string | null;
  /** Free seats are locked until opening a seat ships (BRIEF-076) — CD-14 seat-sheet·3. */
  onPressSeated: (visitId: string, label: string) => void;
}

/** CD-08 R4 compact seat tile (72 px) for the order-entry seat sheet; the tables grid has its own `table/SeatTile` (DR-060). */
export function SeatPickTile({ label, visitId, onPressSeated }: Readonly<SeatPickTileProps>) {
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
      <Text className={cn('text-lg font-sans-bold', seated ? 'text-text-body' : 'text-text-faint')}>{label}</Text>
      <Text className={cn('text-xs font-sans', seated ? 'text-text-accent' : 'text-text-faint')}>
        {seated ? 'มีแขก' : 'ให้ POS เปิด'}
      </Text>
    </Pressable>
  );
}
