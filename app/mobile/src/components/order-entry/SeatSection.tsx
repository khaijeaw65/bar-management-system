import { Text, View } from 'react-native';
import type { TableSummary } from '@bar/contracts';
import type { SeatRef } from '../../hooks/useOpenSeat';
import { SeatPickTile } from './SeatPickTile';

export function bySortOrder(seats: TableSummary[], kind: TableSummary['kind']): TableSummary[] {
  return seats.filter((seat) => seat.kind === kind).sort((left, right) => left.sortOrder - right.sortOrder);
}

/** Tiles 3 per row (CD-14 R2); the last row is padded so tiles keep their width. */
function rowsOf(seats: TableSummary[]): (TableSummary | null)[][] {
  const rows: (TableSummary | null)[][] = [];
  for (let index = 0; index < seats.length; index += 3) {
    const row: (TableSummary | null)[] = seats.slice(index, index + 3);
    while (row.length < 3) row.push(null);
    rows.push(row);
  }
  return rows;
}

export interface SeatActions {
  onPick: (visitId: string, label: string) => void;
  /** Undefined without `visits:open`: free tiles stay locked. */
  onOpen?: (seat: SeatRef) => void;
  pendingSeatId: string | null;
}

interface SeatSectionProps extends SeatActions {
  title: string;
  seats: TableSummary[];
}

export function SeatSection({ title, seats, onPick, onOpen, pendingSeatId }: Readonly<SeatSectionProps>) {
  if (seats.length === 0) return null;
  return (
    <View className="gap-2">
      <Text className="text-sm font-sans-semibold text-text-muted">{title}</Text>
      {rowsOf(seats).map((row) => (
        <View key={row.map((seat) => seat?.id ?? 'pad').join()} className="flex-row gap-2">
          {row.map((seat, index) =>
            seat ? (
              <SeatPickTile
                key={seat.id}
                label={seat.label}
                visitId={seat.currentVisit?.id ?? null}
                onPressSeated={onPick}
                onPressFree={onOpen ? () => onOpen({ id: seat.id, label: seat.label }) : undefined}
                opening={pendingSeatId === seat.id}
                blocked={pendingSeatId !== null && pendingSeatId !== seat.id}
              />
            ) : (
              <View key={`pad-${index}`} className="flex-1" />
            ),
          )}
        </View>
      ))}
    </View>
  );
}
