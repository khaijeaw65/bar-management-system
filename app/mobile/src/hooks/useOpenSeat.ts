import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useToast } from 'heroui-native';
import type { OpenVisitResponse, Visit } from '@bar/contracts';
import { ApiError } from '../lib/api/client';
import { openVisit } from '../lib/api/visits';
import { PERMISSIONS_KEY } from './useMyPermissions';
import { TABLES_KEY } from './useTables';

export interface SeatRef {
  id: string;
  label: string;
}

/** A seat somebody opened a moment ago: the waiter must confirm before ordering into that table (CD-14 §9). */
export interface JoinOffer {
  seat: SeatRef;
  visit: Visit;
}

export const OPEN_SEAT_COPY = {
  forbiddenTitle: 'บัญชีนี้เปิดโต๊ะไม่ได้แล้ว',
  forbiddenBody: 'ให้ POS หรือผู้จัดการเปิดโต๊ะแทน',
  failedTitle: 'เปิดโต๊ะไม่สำเร็จ ลองอีกครั้ง',
  failedBody: 'ยังไม่มีโต๊ะถูกเปิด — ลองซ้ำได้',
  openedTitle: (seat: string) => `เปิดโต๊ะ ${seat} แล้ว`,
  openedBody: 'เลือกเมนูเพื่อเริ่มสั่งได้เลย',
  joinedTitle: (seat: string, guestLabel: string | null) =>
    guestLabel ? `สั่งเข้าโต๊ะ ${seat} ของกลุ่ม${guestLabel}` : `สั่งเข้าโต๊ะ ${seat}`,
  joinedBody: 'ออเดอร์จะเข้าบิลเดียวกัน',
} as const;

/**
 * Opens a free seat from the app (`POST /visits`, first write wins). Only one request is in flight at a time, so a
 * double tap sends one POST; the server's `attached` flag decides between "menu now" and "confirm first".
 */
export function useOpenSeat(onEnter: (visitId: string, seatLabel: string) => void) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const inFlight = useRef(false);
  const [offer, setOffer] = useState<JoinOffer | null>(null);
  // Own state, not mutation.isPending: the tile must show its spinner in the same render as the tap.
  const [pendingSeatId, setPendingSeatId] = useState<string | null>(null);

  const onOpened = (result: OpenVisitResponse, seat: SeatRef) => {
    if (result.attached) {
      setOffer({ seat, visit: result.visit });
      return;
    }
    void queryClient.invalidateQueries({ queryKey: TABLES_KEY });
    toast.show({ variant: 'success', label: OPEN_SEAT_COPY.openedTitle(seat.label), description: OPEN_SEAT_COPY.openedBody });
    onEnter(result.visit.id, seat.label);
  };

  const onFailed = (error: unknown) => {
    if (error instanceof ApiError && error.status === 403) {
      void queryClient.invalidateQueries({ queryKey: PERMISSIONS_KEY });
      toast.show({ variant: 'danger', label: OPEN_SEAT_COPY.forbiddenTitle, description: OPEN_SEAT_COPY.forbiddenBody });
      return;
    }
    toast.show({ variant: 'danger', label: OPEN_SEAT_COPY.failedTitle, description: OPEN_SEAT_COPY.failedBody });
  };

  // Called at tap time, not through useMutation: the POST must leave in the tap's own tick (one tap = one request).
  const open = (seat: SeatRef) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setPendingSeatId(seat.id);
    openVisit({ tableSeatId: seat.id, via: 'app' })
      .then((result) => onOpened(result, seat), onFailed)
      .finally(() => {
        inFlight.current = false;
        setPendingSeatId(null);
      });
  };

  const join = () => {
    if (!offer) return;
    const { seat, visit } = offer;
    setOffer(null);
    toast.show({ variant: 'accent', label: OPEN_SEAT_COPY.joinedTitle(seat.label, visit.guestLabel), description: OPEN_SEAT_COPY.joinedBody });
    onEnter(visit.id, seat.label);
  };

  const chooseOther = () => {
    setOffer(null);
    void queryClient.invalidateQueries({ queryKey: TABLES_KEY });
  };

  return { open, pendingSeatId, offer, join, chooseOther };
}
