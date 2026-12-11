import { useState } from 'react';
import { Text, View } from 'react-native';
import { Alert, Button, Skeleton } from 'heroui-native';
import type { TableSummary } from '@bar/contracts';
import { useTables } from '../../hooks/useTables';
import { useConnectionBanner } from '../../hooks/useConnectionBanner';
import { occupancyLine, TABLES_COPY } from '../../lib/tables/copy';
import { ConnectionBanner } from '../../components/ui/ConnectionBanner';
import { SeatGrid } from '../../components/table/SeatGrid';
import { TableSummarySheet } from '../../components/table/TableSummarySheet';

export default function TablesScreen() {
  // The tab exists only with tables:read (layout `href`), so the screen always asks.
  const { data, isLoading, isRefetching, refetch } = useTables(true);
  const disconnected = useConnectionBanner();
  const [open, setOpen] = useState<TableSummary | null>(null);

  if (isLoading) {
    return (
      <View className="flex-1 bg-bg-app p-4 pt-12 gap-3" testID="tables-loading">
        <Text className="text-2xl font-bold text-text-body font-sans mb-2">{TABLES_COPY.title}</Text>
        <View className="flex-row flex-wrap gap-2">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} isLoading className="w-[48%] h-[104px] rounded-xl bg-surface-card" />
          ))}
        </View>
      </View>
    );
  }

  // A failed background refetch keeps the last grid (TanStack keeps `data`); the banner covers staleness.
  if (!data) {
    return (
      <View className="flex-1 bg-bg-app justify-center items-center p-6 gap-4">
        <Alert status="danger" className="w-full">
          <Alert.Content>
            <Alert.Title className="text-sm font-sans">{TABLES_COPY.loadFailedTitle}</Alert.Title>
            <Alert.Description className="text-xs font-sans">{TABLES_COPY.loadFailedBody}</Alert.Description>
          </Alert.Content>
        </Alert>
        <Button className="bg-surface-raised border border-line px-6 py-3 rounded-xl min-h-[44px]" onPress={() => refetch()}>
          <Button.Label className="text-sm font-semibold text-text-body font-sans">{TABLES_COPY.retry}</Button.Label>
        </Button>
      </View>
    );
  }

  // Keep the sheet on the latest copy of the seat (live refetches), and close it when the visit ends.
  const current = open ? (data.items.find((s) => s.id === open.id) ?? null) : null;

  return (
    <View className="flex-1 bg-bg-app pt-12">
      <View className="flex-row items-baseline justify-between px-4 mb-3">
        <Text className="text-2xl font-bold text-text-body font-sans">{TABLES_COPY.title}</Text>
        {data.items.length > 0 && <Text className="text-sm text-text-muted font-sans">{occupancyLine(data.items)}</Text>}
      </View>
      {disconnected && (
        <View className="px-4 pb-3">
          <ConnectionBanner testID="tables-disconnected" body={TABLES_COPY.disconnectedBody} />
        </View>
      )}
      {data.items.length === 0 ? (
        <Text className="text-base text-text-faint font-sans text-center mt-16">{TABLES_COPY.empty}</Text>
      ) : (
        <SeatGrid seats={data.items} isRefetching={isRefetching} onRefresh={refetch} onOpen={setOpen} />
      )}
      <TableSummarySheet seat={current} onClose={() => setOpen(null)} />
    </View>
  );
}
