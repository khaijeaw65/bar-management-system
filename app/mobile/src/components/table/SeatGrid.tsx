import { RefreshControl, ScrollView, Text, View } from 'react-native';
import type { TableSummary } from '@bar/contracts';
import { TABLES_COPY } from '../../lib/tables/copy';
import { SeatTile } from './SeatTile';

export interface SeatGridProps {
  seats: readonly TableSummary[];
  isRefetching: boolean;
  onRefresh: () => void;
  onOpen: (seat: TableSummary) => void;
}

function bySortOrder(a: TableSummary, b: TableSummary): number {
  return a.sortOrder - b.sortOrder;
}

/** tables·1: โต๊ะ then เคาน์เตอร์, each by `sortOrder`; a section with no seats is left out. */
export function SeatGrid({ seats, isRefetching, onRefresh, onOpen }: Readonly<SeatGridProps>) {
  const sections = [
    { key: 'table', title: TABLES_COPY.tables, items: seats.filter((s) => s.kind === 'table').sort(bySortOrder) },
    { key: 'counter', title: TABLES_COPY.counters, items: seats.filter((s) => s.kind === 'counter').sort(bySortOrder) },
  ].filter((s) => s.items.length > 0);

  return (
    <ScrollView
      contentContainerClassName="px-4 pb-10 gap-5"
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={onRefresh} />}
    >
      {sections.map((section) => (
        <View key={section.key} testID={`seat-section-${section.key}`} className="gap-3">
          <Text className="text-base font-semibold text-text-muted font-sans">{section.title}</Text>
          <View className="flex-row flex-wrap gap-2">
            {section.items.map((seat) => (
              <SeatTile key={seat.id} seat={seat} onPress={onOpen} />
            ))}
          </View>
        </View>
      ))}
    </ScrollView>
  );
}
