import { useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import type { TableSummary } from '@bar/contracts';

/**
 * Which seat's summary sheet is open. A tapped push carries `seatId` (BRIEF-065): it opens that seat, and closing
 * the sheet clears the param, so the next push for the same seat is a new navigation and opens it again.
 * Ids come from outside, so match, never assume.
 */
export function useSeatSheet(seats: readonly TableSummary[] | undefined) {
  const { seatId } = useLocalSearchParams<{ seatId?: string }>();
  const router = useRouter();
  const [openId, setOpenId] = useState<string | null>(null);

  const wantedId = openId ?? seatId ?? null;
  // Live refetches keep the sheet on the latest copy of the seat; it closes when the seat disappears.
  const current = wantedId ? (seats?.find((s) => s.id === wantedId) ?? null) : null;

  return {
    current,
    open: (seat: TableSummary) => setOpenId(seat.id),
    close: () => {
      setOpenId(null);
      if (seatId) router.setParams({ seatId: undefined });
    },
  };
}
