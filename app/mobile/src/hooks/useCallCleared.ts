import { useCallback, useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useToast } from 'heroui-native';
import { TableStaffCallClearedPayloadSchema, type TableList } from '@bar/contracts';
import { consumeAckedHere } from '../lib/tables/acked-here';
import { answeredToastLabel, callToastId } from '../lib/tables/copy';
import { TABLES_KEY } from './useTables';

/**
 * `table.staff_call_cleared` (AC-4): close this phone's call Toast at once; when another staff
 * answered, say who. `acknowledgedBy: null` (bill paid at the POS) or this phone's own echo → silent.
 */
export function useCallCleared(): (payload: unknown) => void {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const toastRef = useRef(toast);
  useEffect(() => {
    toastRef.current = toast;
  }, [toast]);

  return useCallback(
    (payload: unknown) => {
      const cleared = TableStaffCallClearedPayloadSchema.safeParse(payload);
      if (!cleared.success) return;
      const { tableSeatId, acknowledgedBy } = cleared.data;
      toastRef.current.hide(callToastId(tableSeatId));
      const mine = consumeAckedHere(tableSeatId);
      if (!acknowledgedBy || mine) return;
      const seat = queryClient.getQueryData<TableList>(TABLES_KEY)?.items.find((s) => s.id === tableSeatId);
      if (!seat) return;
      toastRef.current.show({ variant: 'default', label: answeredToastLabel(acknowledgedBy.displayName, seat.label) });
    },
    [queryClient],
  );
}
