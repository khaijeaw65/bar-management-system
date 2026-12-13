import { Pressable, Text } from 'react-native';
import { cn } from 'heroui-native';

export interface SeatPickTileProps {
  label: string;
  /** null = free seat. */
  visitId: string | null;
  onPressSeated: (visitId: string, label: string) => void;
  /** Set when the staff may open free seats (`visits:open`, BRIEF-076); without it a free tile stays locked (CD-14 seat-sheet·3). */
  onPressFree?: () => void;
  /** This tile's open request is in flight. */
  opening?: boolean;
  /** Another tile's open request is in flight: nothing else can be tapped (J2·3). */
  blocked?: boolean;
}

/** CD-08 R4 compact seat tile (72 px) for the order-entry seat sheet; the tables grid has its own `table/SeatTile` (DR-060). */
export function SeatPickTile({ label, visitId, onPressSeated, onPressFree, opening = false, blocked = false }: Readonly<SeatPickTileProps>) {
  const seated = visitId !== null;
  const canOpen = !seated && onPressFree !== undefined;
  const enabled = (seated || canOpen) && !opening && !blocked;
  let caption = 'ให้ POS เปิด';
  if (seated) caption = 'มีแขก';
  else if (opening) caption = 'กำลังเปิด…';
  else if (canOpen) caption = 'เปิดโต๊ะและสั่ง';
  const live = seated || canOpen;
  return (
    <Pressable
      testID={`seat-tile-${label}`}
      disabled={!enabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: !enabled, busy: opening }}
      onPress={() => {
        if (visitId) onPressSeated(visitId, label);
        else onPressFree?.();
      }}
      className={cn(
        'flex-1 h-18 rounded-xl border items-center justify-center gap-0.5',
        live ? 'bg-surface-card border-line-accent' : 'bg-bg-sunken border-line',
        blocked && 'opacity-50',
      )}
    >
      <Text className={cn('text-lg font-sans-bold', live ? 'text-text-body' : 'text-text-faint')}>{label}</Text>
      <Text className={cn('text-xs font-sans', live ? 'text-text-accent' : 'text-text-faint')}>{caption}</Text>
    </Pressable>
  );
}
