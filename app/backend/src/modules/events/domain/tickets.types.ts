import type { CreateTicketHold, HoldLimitData } from '@bar/contracts';

/** Domain shapes for ticket holds (ticketing T②, BRIEF-141). Money stays a NUMERIC string end to end. */

export type HoldLimitReason = HoldLimitData['reason'];

export type TicketHoldStatus = 'held' | 'paid' | 'rejected';

/** A ticketed event that is on sale now (P-3.1): published, ticketed, priced, seated, not ended. */
export interface IOnSaleEvent {
  id: string;
  startsAt: Date;
  endsAt: Date;
  ticketPrice: string;
  earlyBirdPrice: string | null;
  earlyBirdUntil: Date | null;
  capacity: number;
  maxPerOrder: number;
  maxPerPhone: number;
}

/** What the guest asked for, already parsed: the name trimmed, the phone normalised (P-2). */
export interface ITicketHoldRequest {
  eventId: string;
  buyerName: string;
  buyerPhone: string;
  qty: number;
}

/** One public hold call as the controller hands it over (P-1). */
export interface ITicketHoldCommand {
  eventId: string;
  input: CreateTicketHold;
  ip: string;
  idempotencyKey: string | null;
}

/** The locked event, the request, the writer's one "now" and the price at that now — what a new hold row is built from. */
export interface IHoldDraft {
  event: IOnSaleEvent;
  request: ITicketHoldRequest;
  now: Date;
  unitPrice: string;
}

/** The row the writer stores (P-3.8). */
export interface INewTicketHold {
  eventId: string;
  buyerName: string;
  buyerPhone: string;
  consentAt: Date;
  qty: number;
  unitPrice: string;
  amount: string;
  qrPayload: string;
  expiresAt: Date;
  phonePurgeAt: Date;
}

export interface ITicketHold {
  id: string;
  eventId: string;
  qty: number;
  unitPrice: string;
  amount: string;
  qrPayload: string;
  expiresAt: Date;
  status: TicketHoldStatus;
}

/** Per-phone use is counted against one normalised phone at one "now" (P-3.4). */
export interface IPhoneUseQuery {
  eventId: string;
  buyerPhone: string;
  now: Date;
}

/* ---------- Slip → issue (ticketing T③, BRIEF-142) ---------- */

/** A hold as the slip path reads it (P-2, P-3). */
export interface ISlipHold {
  id: string;
  eventId: string;
  qty: number;
  amount: string;
  status: TicketHoldStatus;
  slipTransRef: string | null;
}

/**
 * The hold under `FOR UPDATE` (P-3.2, P-3.4). `isExpired` is judged at lock time; `isCountedAsHeld` says whether
 * the seat count's `expires_at > now()` (the transaction's start) still counts this hold's own seats.
 */
export interface ILockedSlipHold extends ISlipHold {
  isExpired: boolean;
  isCountedAsHeld: boolean;
}

/** What a settled hold records from the slip (P-3.4, P-3.6). */
export interface IHoldSlipRecord {
  holdId: string;
  slipTransRef: string;
  slipAmount: string;
}

/** P-3.6: the paid hold also gets its paid time. */
export interface IHoldPaidRecord extends IHoldSlipRecord {
  paidAt: Date;
}

/** One `ticket` row as the issue writes it (P-3.7). */
export interface INewTicket {
  id: string;
  eventId: string;
  holdId: string;
  shortCode: string;
  codeHash: string;
}

/** A stored ticket of a hold. */
export interface ITicketRecord {
  id: string;
  shortCode: string;
  checkedInAt: Date | null;
}

/** A new link token for a stored ticket (P-4). */
export interface ITicketTokenRotation {
  ticketId: string;
  codeHash: string;
}

/** A ticket with its plain link token — held in memory only, for the slip answer (P-3.8). */
export interface IIssuedTicket {
  ticketId: string;
  shortCode: string;
  checkedInAt: Date | null;
  token: string;
}

/** The transaction's result: tickets (new or re-tokened, P-4), or a late hold rejected for want of seats (P-3.4). */
export type TicketIssueOutcome =
  | { kind: 'issued'; holdId: string; qty: number; tickets: IIssuedTicket[] }
  | { kind: 'reissued'; holdId: string; tickets: IIssuedTicket[] }
  | { kind: 'rejected' };

/** The outcomes that answer 200 (P-3.8, P-4). */
export type TicketsOutcome = Exclude<TicketIssueOutcome, { kind: 'rejected' }>;

/** The e-ticket page's purchase (P-5): event, buyer name and every ticket of the hold — no phone, no amount. */
export interface IETicketPurchase {
  eventId: string;
  title: string;
  startsAt: Date;
  endsAt: Date;
  posterKey: string | null;
  buyerName: string;
  tickets: ITicketRecord[];
}
