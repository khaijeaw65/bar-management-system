import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { UseQueryResult } from '@tanstack/react-query';
import { Alert, BottomSheet, Button, Skeleton } from 'heroui-native';
import type { TableList, TableSummary } from '@bar/contracts';
import { useCanOpenVisits } from '../../hooks/useMyPermissions';
import { useOpenSeat, type SeatRef } from '../../hooks/useOpenSeat';
import { useTables } from '../../hooks/useTables';
import { JoinDialog } from './JoinDialog';
import { SeatPickTile } from './SeatPickTile';
import { SheetScrollView } from '../ui/sheet-inputs';

export interface SeatSheetProps {
  isOpen: boolean;
  onClose: () => void;
}

const LOCKED_NOTICE = 'บัญชีนี้สั่งได้เฉพาะโต๊ะที่เปิดแล้ว — โต๊ะว่างให้ POS หรือผู้จัดการเปิด';

function bySortOrder(seats: TableSummary[], kind: TableSummary['kind']): TableSummary[] {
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

interface SeatActions {
  onPick: (visitId: string, label: string) => void;
  /** Undefined without `visits:open`: free tiles stay locked. */
  onOpen?: (seat: SeatRef) => void;
  pendingSeatId: string | null;
}

interface SeatSectionProps extends SeatActions {
  title: string;
  seats: TableSummary[];
}

function SeatSection({ title, seats, onPick, onOpen, pendingSeatId }: Readonly<SeatSectionProps>) {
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
      <BottomSheet isOpen={isOpen} onOpenChange={(open) => !open && onClose()}>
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
