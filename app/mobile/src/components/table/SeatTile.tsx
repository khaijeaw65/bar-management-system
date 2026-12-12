import { Pressable, Text, View } from 'react-native';
import type { TableSummary } from '@bar/contracts';
import { callReasonText } from '../../lib/tables/copy';

export interface SeatTileProps {
  seat: TableSummary;
  /** Only busy seats open the summary sheet (tables·3). */
  onPress: (seat: TableSummary) => void;
}

function skinClass(seat: TableSummary): string {
  if (seat.staffCall) return 'bg-accent-soft border-accent';
  if (seat.currentVisit) return 'bg-surface-card border-line';
  return 'bg-bg-sunken border-line-hairline';
}

function stateLabel(seat: TableSummary): string {
  if (seat.staffCall) return callReasonText(seat.staffCall);
  return seat.currentVisit ? `ใช้งาน ${seat.currentVisit.itemCount} รายการ` : 'ว่าง';
}

/** CD-08 §8 custom `SeatTile`: table 104 (2/row), counter 84 (3/row); free = muted, call = accent skin. */
export function SeatTile({ seat, onPress }: Readonly<SeatTileProps>) {
  const visit = seat.currentVisit;
  const size = seat.kind === 'table' ? 'w-[48%] h-[104px]' : 'w-[31%] h-[84px]';
  return (
    <Pressable
      testID={`seat-tile-${seat.label}`}
      accessibilityRole="button"
      accessibilityLabel={`${seat.label} ${stateLabel(seat)}`}
      disabled={!visit}
      onPress={() => onPress(seat)}
      className={`${size} rounded-xl border p-3 justify-between ${skinClass(seat)}`}
    >
      <Text className={`text-lg font-bold font-sans ${visit ? 'text-text-body' : 'text-text-faint'}`}>
        {seat.label}
      </Text>
      <View className="gap-0.5">
        {visit?.guestLabel ? (
          <Text numberOfLines={1} className="text-sm text-text-muted font-sans">
            {visit.guestLabel}
          </Text>
        ) : null}
        {seat.staffCall ? (
          <Text numberOfLines={1} testID={`seat-call-${seat.label}`} className="text-xs font-semibold text-text-accent font-sans">
            {callReasonText(seat.staffCall)}
          </Text>
        ) : null}
        {visit && !seat.staffCall ? (
          <Text className="text-xs text-text-faint font-sans">{visit.itemCount} รายการ</Text>
        ) : null}
      </View>
    </Pressable>
  );
}
