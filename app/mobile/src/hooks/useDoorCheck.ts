import { useCallback, useEffect, useRef, useState } from 'react';
import { TicketCodeSchema } from '@bar/contracts';
import { ApiError } from '../lib/api/client';
import { checkInCard, failureCard, notFoundCard, type DoorCard } from '../lib/door/copy';
import { useCheckIn } from './useCheckIn';

const CARD_MS = 2000;

/**
 * The check → card flow both door screens share (P-5): a valid card closes itself after 2 s, every other card stays
 * until dismissed. `onClose` fires whenever a card closes (the scan screen releases its gate there).
 */
export function useDoorCheck(eventId: string, eventTitle: string, onClose?: () => void) {
  const checkIn = useCheckIn(eventId);
  const [card, setCard] = useState<DoorCard | null>(null);
  const [checking, setChecking] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const mounted = useRef(true);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const dismiss = useCallback(() => {
    setCard(null);
    closeRef.current?.();
  }, []);

  useEffect(() => {
    if (card?.tone !== 'success') return undefined;
    const timer = setTimeout(dismiss, CARD_MS);
    return () => clearTimeout(timer);
  }, [card, dismiss]);

  /** `text` as read or typed; anything that is not a ticket code gets the not-found card, no request. */
  const check = useCallback(
    async (text: string) => {
      const parsed = TicketCodeSchema.safeParse(text);
      if (!parsed.success) {
        setCard(notFoundCard('—'));
        return;
      }
      setChecking(true);
      try {
        const result = await checkIn.mutateAsync(parsed.data);
        if (mounted.current) setCard(checkInCard(result, eventTitle));
      } catch (error) {
        if (!mounted.current) return;
        if (error instanceof ApiError && error.status === 403) setForbidden(true);
        else setCard(failureCard(error, parsed.data));
      } finally {
        if (mounted.current) setChecking(false);
      }
    },
    [checkIn, eventTitle],
  );

  const next = useCallback(() => {
    if (!card?.next) return;
    const code = card.next;
    setCard(null);
    void check(code);
  }, [card, check]);

  return { card, checking, forbidden, check, next, dismiss };
}
