import { fromSatang, toSatang } from '../../../common/money.js';
import type { IEventRecord } from '../domain/events.types.js';
import type { IOnSaleEvent } from '../domain/tickets.types.js';

// Pure rules of a ticket hold (BRIEF-141 P-2, P-3). "now" is the writer's one Clock read.
const HOLD_MS = 15 * 60 * 1000;
const PHONE_KEPT_MS = 30 * 24 * 60 * 60 * 1000;

/** `+66 81…`, `081-…` and `081…` are one phone: digits only, a leading 66 becomes 0 (rate limit and row alike). */
export function normalisePhone(phone: string): string {
  return phone.replace(/\D/g, '').replace(/^66/, '0');
}

/** P-3.1: the event as on sale now, or null — missing price or seats, not published, not ticketed, or ended. */
export function onSaleEvent(event: IEventRecord, now: Date): IOnSaleEvent | null {
  if (event.status !== 'published' || event.kind !== 'ticketed') return null;
  if (event.ticketPrice === null || event.capacity === null) return null;
  if (event.endsAt.getTime() <= now.getTime()) return null;
  return {
    id: event.id,
    startsAt: event.startsAt,
    endsAt: event.endsAt,
    ticketPrice: event.ticketPrice,
    earlyBirdPrice: event.earlyBirdPrice,
    earlyBirdUntil: event.earlyBirdUntil,
    capacity: event.capacity,
    maxPerOrder: event.maxPerOrder,
    maxPerPhone: event.maxPerPhone,
  };
}

/** P-3.6: the early-bird price while its date is still ahead, else the ticket price. */
export function unitPriceAt(event: IOnSaleEvent, now: Date): string {
  if (event.earlyBirdPrice === null || event.earlyBirdUntil === null) return event.ticketPrice;
  return event.earlyBirdUntil.getTime() > now.getTime() ? event.earlyBirdPrice : event.ticketPrice;
}

/** qty × unit in satang, back to a 2-decimal string (no float money). */
export function holdAmount(unitPrice: string, qty: number): string {
  return fromSatang(toSatang(unitPrice) * qty);
}

export function holdExpiresAt(now: Date): Date {
  return new Date(now.getTime() + HOLD_MS);
}

/** R5: the buyer phone goes 30 days after the event starts, fixed when the hold is written. */
export function ticketPhonePurgeAt(startsAt: Date): Date {
  return new Date(startsAt.getTime() + PHONE_KEPT_MS);
}

/** P-3.4: seats the phone may still take; never below 0. */
export function phoneSeatsLeft(maxPerPhone: number, used: number): number {
  return Math.max(0, maxPerPhone - used);
}

/** P-3.5 / PS6: free seats now; never below 0 (capacity may have been lowered by hand). */
export function seatsAvailable(capacity: number, sold: number, held: number): number {
  return Math.max(0, capacity - sold - held);
}
