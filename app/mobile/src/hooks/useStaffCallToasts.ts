import { useEffect, useRef } from 'react';
import { useToast } from 'heroui-native';
import { canAcknowledge, callReasonText, callToastId, callToastLabel, TABLES_COPY } from '../lib/tables/copy';
import { useAcknowledgeCall } from './useAcknowledgeCall';
import { useTables } from './useTables';

/**
 * notifications·c: one sticky Toast per open call with "รับทราบ", on any tab. Driven by `GET /tables`
 * (refetched on `table.staff_called`), so mock mode and the live API take the same path.
 */
export function useStaffCallToasts(enabled: boolean): void {
  const { data } = useTables(enabled);
  const { toast } = useToast();
  const { acknowledge } = useAcknowledgeCall();
  // seatId → calledAt of the call whose Toast is up: a seat that calls again (new calledAt) always re-shows,
  // even when the cleared event and the new call land in the same refetch window.
  const shown = useRef(new Map<string, string>());
  const ackRef = useRef(acknowledge);
  useEffect(() => {
    ackRef.current = acknowledge;
  }, [acknowledge]);

  useEffect(() => {
    if (!data) return;
    const open = new Map(data.items.filter((s) => canAcknowledge(s.staffCall)).map((s) => [s.id, s]));
    open.forEach((seat, seatId) => {
      if (!seat.staffCall || shown.current.get(seatId) === seat.staffCall.calledAt) return;
      if (shown.current.has(seatId)) toast.hide(callToastId(seatId));
      shown.current.set(seatId, seat.staffCall.calledAt);
      toast.show({
        id: callToastId(seatId),
        variant: 'accent',
        label: callToastLabel(seat.label),
        description: callReasonText(seat.staffCall),
        actionLabel: TABLES_COPY.acknowledge,
        duration: 'persistent',
        onActionPress: () => ackRef.current(seatId),
      });
    });
    shown.current.forEach((_calledAt, seatId) => {
      if (open.has(seatId)) return;
      shown.current.delete(seatId);
      toast.hide(callToastId(seatId));
    });
  }, [data, toast]);
}
