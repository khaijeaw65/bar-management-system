import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { UseQueryResult } from '@tanstack/react-query';
import { Alert, BottomSheet, Button, Skeleton } from 'heroui-native';
import type { TableList } from '@bar/contracts';
import { useCanOpenVisits } from '../../hooks/useMyPermissions';
import { useOpenSeat } from '../../hooks/useOpenSeat';
import { useTables } from '../../hooks/useTables';
import { JoinDialog } from './JoinDialog';
import { SeatSection, bySortOrder, type SeatActions } from './SeatSection';
import { SheetScrollView } from '../ui/sheet-inputs';

export interface SeatSheetProps {
  isOpen: boolean;
  onClose: () => void;
}

const LOCKED_NOTICE = 'บัญชีนี้สั่งได้เฉพาะโต๊ะที่เปิดแล้ว — โต๊ะว่างให้ POS หรือผู้จัดการเปิด';

interface SeatBodyProps extends SeatActions {
  tables: UseQueryResult<TableList>;
}

function SeatBody({ tables, onPick, onOpen, pendingSeatId }: Readonly<SeatBodyProps>) {
  if (tables.isPending) {
    return (
      <View testID="seat-sheet-loading" className="gap-2">
        {[1, 2].map((row) => (
          <Skeleton key={row} isLoading className="h-18 rounded-xl bg-surface-card" />
        ))}
      </View>
    );
  }
  if (tables.isError) {
    return (
      <View className="gap-3">
        <Alert status="danger">
          <Alert.Content>
            <Alert.Title className="text-sm font-sans">โหลดโต๊ะไม่สำเร็จ</Alert.Title>
          </Alert.Content>
        </Alert>
        <Button variant="secondary" className="min-h-11" onPress={() => tables.refetch()}>
          <Button.Label className="font-sans">ลองอีกครั้ง</Button.Label>
        </Button>
      </View>
    );
  }
  const seats = tables.data.items;
  return (
    <View className="gap-4">
      {!onOpen && seats.some((seat) => seat.currentVisit === null) && (
        <Text className="text-xs font-sans text-text-muted">{LOCKED_NOTICE}</Text>
      )}
      <SeatSection title="เคาน์เตอร์" seats={bySortOrder(seats, 'counter')} onPick={onPick} onOpen={onOpen} pendingSeatId={pendingSeatId} />
      <SeatSection title="โต๊ะ" seats={bySortOrder(seats, 'table')} onPick={onPick} onOpen={onOpen} pendingSeatId={pendingSeatId} />
    </View>
  );
}

/** CD-14 seat sheet: seated seat → menu for its visit; a free seat opens with `visits:open` (J2), else stays locked. */
export function SeatSheet({ isOpen, onClose }: Readonly<SeatSheetProps>) {
  const router = useRouter();
  // Queried here, outside the portal: HeroUI renders sheet content above QueryClientProvider.
  // Same cache as the tables tab (BRIEF-062), so its realtime refetch keeps the seat list fresh.
  const tables = useTables(isOpen);
  const canOpen = useCanOpenVisits();
  const pick = (visitId: string, label: string) => {
    onClose();
    router.push(`/order/${visitId}?seat=${encodeURIComponent(label)}`);
  };
  const seatOpening = useOpenSeat(pick);
  return (
    <>
      <BottomSheet isOpen={isOpen} onOpenChange={(open) => !open && !seatOpening.ignoreSheetClose() && onClose()}>
        <BottomSheet.Portal>
          <BottomSheet.Overlay />
          {/*
            Fixed height, as ItemSheet: a dynamically sized sheet grows past the screen instead of
            letting its scroll view scroll, so seats below the edge were unreachable (B6 O2, checked on device).
          */}
          <BottomSheet.Content
            snapPoints={['92%']}
            enableDynamicSizing={false}
            enableOverDrag={false}
            contentContainerClassName="h-full"
            backgroundClassName="rounded-t-xl bg-surface-overlay"
          >
            {/* Body only while open: the portal keeps a closed sheet mounted off-screen. */}
            {isOpen && (
              // Scrolls: a bar with more seats than fit must still reach every tile (B6 O2).
              <SheetScrollView contentContainerClassName="px-4 pb-8 gap-4">
                <BottomSheet.Title className="text-lg font-sans-bold text-text-body">สั่งให้โต๊ะไหน?</BottomSheet.Title>
                <SeatBody tables={tables} onPick={pick} onOpen={canOpen ? seatOpening.open : undefined} pendingSeatId={seatOpening.pendingSeatId} />
              </SheetScrollView>
            )}
          </BottomSheet.Content>
        </BottomSheet.Portal>
      </BottomSheet>
      <JoinDialog offer={seatOpening.offer} onJoin={seatOpening.join} onChooseOther={seatOpening.chooseOther} />
    </>
  );
}
