import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Alert, Button, Skeleton } from 'heroui-native';
import type { TableSummary, Ticket } from '@bar/contracts';
import { useCanCreateOrders, useCanCreatePayment } from '../../hooks/useMyPermissions';
import { useVisitTickets } from '../../hooks/useTables';
import { TABLES_COPY } from '../../lib/tables/copy';
import { openTicketDetail } from '../../lib/tickets/open-detail';
import { SummarySections } from './SummarySections';
import { SummaryPaymentActions } from './SummaryPaymentActions';
import { SummaryPaymentChip } from './SummaryPaymentChip';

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
 * tables·3: what is still waiting and what was served. No close / pay / void (DR-009); the one action is
 * "สั่งออเดอร์" (CD-08 R8, BRIEF-076), shown only with `orders:create`.
 */
export function TableSummarySheet({ seat, onClose }: Readonly<TableSummarySheetProps>) {
  const visit = seat?.currentVisit ?? null;
  const canOrder = useCanCreateOrders();
  const canCreatePayment = useCanCreatePayment();
  // Close first: the sheet is an RN Modal, so pushing first would leave it over the detail (H8).
  const openDetail = (ticket: Ticket) => {
    onClose();
    openTicketDetail(ticket);
  };
  // Same order as openDetail: the sheet is an RN Modal, so close it before pushing the menu.
  const orderHere = (visitId: string, label: string) => {
    onClose();
    router.push(`/order/${visitId}?seat=${encodeURIComponent(label)}`);
  };
  return (
    // RN `Modal`, as BRIEF-060, by choice: @gorhom/bottom-sheet is installed (package.json), but the sheet stays a
    // Modal so its Alerts, picker and buttons share one native window.
    <Modal visible={visit !== null} transparent animationType="slide" onRequestClose={onClose}>
      <View className="flex-1 justify-end">
      <Pressable testID="summary-scrim" accessibilityLabel="ปิด" className="absolute inset-0 bg-bg-sunken opacity-70" onPress={onClose} />
      {seat && visit && (
        <View testID="table-summary" className="bg-surface-overlay rounded-t-xl px-4 pt-3 pb-7 max-h-[80%]">
          <View className="self-center w-9 h-1 rounded-full bg-line-strong mb-3" />
          <View className="flex-row items-center gap-2.5">
            <Text className="flex-1 text-lg font-bold text-text-body font-sans" numberOfLines={1}>{`โต๊ะ ${seat.label}`}</Text>
            {visit.paymentPending && <SummaryPaymentChip visitId={visit.id} />}
          </View>
          {visit.guestLabel ? <Text className="text-sm text-text-muted font-sans">{visit.guestLabel}</Text> : null}
          <ScrollView className="mt-3" contentContainerClassName="pb-4">
            <SheetContent visitId={visit.id} onOpen={openDetail} />
          </ScrollView>
          <View testID="summary-actions" className="gap-2 mt-2">
            {visit.paymentPending && <SummaryPaymentActions seat={seat} onClose={onClose} />}
            {canOrder && (
              <Button
                testID="summary-order"
                variant={visit.paymentPending && canCreatePayment ? 'secondary' : 'primary'}
                size="lg"
                className="min-h-13 rounded-xl"
                onPress={() => orderHere(visit.id, seat.label)}
              >
                <Button.Label className="font-sans-semibold">สั่งออเดอร์</Button.Label>
              </Button>
            )}
          </View>
          <Text className="text-xs text-text-faint font-sans text-center pt-2">{visit.paymentPending && canCreatePayment ? TABLES_COPY.posNotePending : TABLES_COPY.posNote}</Text>
        </View>
      )}
      </View>
    </Modal>
  );
}
