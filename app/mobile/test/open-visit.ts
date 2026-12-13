import type { OpenVisitResponse } from '@bar/contracts';

/** BRIEF-076 acceptance helpers: a `POST /visits` answer for the free seat C3 (seat id …009 in the tables fixture). */
export const C3_SEAT_ID = 'e0000001-0000-4000-8000-000000000009';
export const NEW_VISIT_ID = 'd0000001-0000-4000-8000-000000000099';
export const OPENED_AT = '2026-12-13T14:02:00.000Z';

interface OpenAnswerOptions {
  attached: boolean;
  guestLabel?: string | null;
  openedByName?: string | null;
}

export function openAnswer({ attached, guestLabel = null, openedByName = null }: OpenAnswerOptions): OpenVisitResponse {
  return {
    attached,
    visit: {
      id: NEW_VISIT_ID,
      tableSeatId: C3_SEAT_ID,
      seatLabel: 'C3',
      seatKind: 'counter',
      state: 'open',
      openedAt: OPENED_AT,
      closedAt: null,
      guestLabel,
      openedBy: openedByName ? { staffId: 'c0000000-0000-4000-8000-0000000000e2', displayName: openedByName } : null,
      openedVia: attached ? 'pos' : 'app',
    },
  };
}
