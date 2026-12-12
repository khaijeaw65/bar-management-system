import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { Alert, Button, Skeleton } from 'heroui-native';
import type { TableSummary, Ticket } from '@bar/contracts';
import { useVisitTickets } from '../../hooks/useTables';
import { TABLES_COPY } from '../../lib/tables/copy';
import { openTicketDetail } from '../../lib/tickets/open-detail';
import { SummarySections } from './SummarySections';

export interface TableSummarySheetProps {
  /** The tapped busy seat; null = closed. */
  seat: TableSummary | null;
  onClose: () => void;
}

function SheetContent({ visitId, onOpen }: Readonly<{ visitId: string; onOpen: (ticket: Ticket) => void }>) {
  const { data, isLoading, isError, refetch } = useVisitTickets(visitId);
  if (isLoading) {
    return (
      <View testID="summary-loading" className="gap-3">
        {[1, 2].map((i) => (
          <Skeleton key={i} isLoading className="h-20 rounded-xl bg-surface-card" />
        ))}
      </View>
    );
  }
  if (isError || !data) {
    return (
      <View className="gap-3">
        <Alert status="danger" className="w-full">
          <Alert.Content>
            <Alert.Title className="text-sm font-sans">โหลดออเดอร์ไม่สำเร็จ</Alert.Title>
            <Alert.Description className="text-xs font-sans">{TABLES_COPY.loadFailedBody}</Alert.Description>
          </Alert.Content>
        </Alert>
        <Button variant="secondary" className="min-h-[44px] rounded-xl" onPress={() => refetch()}>
          <Button.Label className="font-sans">{TABLES_COPY.retry}</Button.Label>
        </Button>
      </View>
    );
  }
  return <SummarySections tickets={data.items} onOpen={onOpen} />;
}

/**
 * tables·3: what is still waiting and what was served. Read-only by design — no close / pay / void
 * (DR-009), and "สั่งออเดอร์" stays hidden until M6 (BRIEF-062 §2).
 */
export function TableSummarySheet({ seat, onClose }: Readonly<TableSummarySheetProps>) {
  const visit = seat?.currentVisit ?? null;
  // Close first: the sheet is an RN Modal, so pushing first would leave it over the detail (H8).
  const openDetail = (ticket: Ticket) => {
    onClose();
    openTicketDetail(ticket);
  };
  return (
    // RN `Modal`, as BRIEF-060: HeroUI Native's BottomSheet needs @gorhom/bottom-sheet, not installed.
    <Modal visible={visit !== null} transparent animationType="slide" onRequestClose={onClose}>
      <View className="flex-1 justify-end">
      <Pressable testID="summary-scrim" accessibilityLabel="ปิด" className="absolute inset-0 bg-bg-sunken opacity-70" onPress={onClose} />
      {seat && visit && (
        <View testID="table-summary" className="bg-surface-overlay rounded-t-xl px-4 pt-3 pb-7 max-h-[80%]">
          <View className="self-center w-9 h-1 rounded-full bg-line-strong mb-3" />
          <Text className="text-lg font-bold text-text-body font-sans">{`โต๊ะ ${seat.label}`}</Text>
          {visit.guestLabel ? <Text className="text-sm text-text-muted font-sans">{visit.guestLabel}</Text> : null}
          <ScrollView className="mt-3" contentContainerClassName="pb-4">
            <SheetContent visitId={visit.id} onOpen={openDetail} />
          </ScrollView>
          <Text className="text-xs text-text-faint font-sans text-center pt-2">{TABLES_COPY.posNote}</Text>
        </View>
      )}
      </View>
    </Modal>
  );
}
