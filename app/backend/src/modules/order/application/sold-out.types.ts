import type { AvailabilityTicket, MenuItem, NotVoidedTicket } from '@bar/contracts';
import type { StockChange } from '../../inventory/domain/stock-ledger.types.js';
import type { TicketView } from './present-order.js';

export interface ToggleOutcome {
  changed: boolean;
  available: boolean;
  item: MenuItem;
  autoVoided: AvailabilityTicket[];
  notVoided: NotVoidedTicket[];
  cancelled: TicketView[];
  /** Visits that lost lines to the 86 — their guests' tabs changed. */
  voidedVisits: string[];
  stockChange: StockChange;
}

/** `cancelledLineIds`: the lines this 86 actually cancelled, for the one stock give-back after the visit loop (P-7). */
export type VoidTicketsOutcome = Pick<ToggleOutcome, 'autoVoided' | 'notVoided' | 'cancelled'> & {
  cancelledLineIds: string[];
};

export type VoidedLines = Pick<ToggleOutcome, 'autoVoided' | 'notVoided' | 'cancelled' | 'voidedVisits' | 'stockChange'>;

export interface SeatRef {
  seatLabel: string;
  ticketId: string;
}
