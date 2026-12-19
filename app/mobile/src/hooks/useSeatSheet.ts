import { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import type { TableSummary } from '@bar/contracts';

/**
 * Which seat's summary sheet is open. A tapped push carries `seatId` (BRIEF-065): it opens that seat once,
 * and closing the sheet marks the param handled so it does not reopen. Ids come from outside, so match, never assume.
 */
export function useSeatSheet(seats: readonly TableSummary[] | undefined) {
  const { seatId } = useLocalSearchParams<{ seatId?: string }>();
  const [openId, setOpenId] = useState<string | null>(null);
  const [handledId, setHandledId] = useState<string | null>(null);

  const pushedId = seatId && seatId !== handledId ? seatId : null;
  const wantedId = openId ?? pushedId;
  // Live refetches keep the sheet on the latest copy of the seat; it closes when the seat disappears.
  const current = wantedId ? (seats?.find((s) => s.id === wantedId) ?? null) : null;

  return {
    current,
    open: (seat: TableSummary) => setOpenId(seat.id),
    close: () => {
      setOpenId(null);
      if (seatId) setHandledId(seatId);
    },
  };
}
