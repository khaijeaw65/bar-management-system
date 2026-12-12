import { useRef } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useToast } from 'heroui-native';
import type { AcknowledgeCallResult } from '@bar/contracts';
import { acknowledgeCall } from '../lib/api/tables';
import { consumeAckedHere, markAckedHere } from '../lib/tables/acked-here';
import { TABLES_COPY, callToastId } from '../lib/tables/copy';
import { TABLES_KEY } from './useTables';

/** "รับทราบ": one POST per open call, however often the button is pressed (AC-3). */
export function useAcknowledgeCall() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const inFlight = useRef(new Set<string>());

  const mutation = useMutation<AcknowledgeCallResult, Error, string>({
    mutationFn: acknowledgeCall,
    onMutate: (seatId) => {
      markAckedHere(seatId);
    },
    onSuccess: (_result, seatId) => {
      toast.hide(callToastId(seatId));
      void queryClient.invalidateQueries({ queryKey: TABLES_KEY });
    },
    onError: (_error, seatId) => {
      consumeAckedHere(seatId);
      toast.show({ variant: 'danger', label: TABLES_COPY.ackFailedTitle, description: TABLES_COPY.ackFailedBody });
    },
    onSettled: (_data, _error, seatId) => {
      inFlight.current.delete(seatId);
    },
  });

  const { mutate } = mutation;
  const acknowledge = (seatId: string) => {
    if (inFlight.current.has(seatId)) return;
    inFlight.current.add(seatId);
    mutate(seatId);
  };

  return { acknowledge, isPending: mutation.isPending };
}
