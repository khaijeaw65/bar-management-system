import type { EventWrite } from '@bar/contracts';
import { DomainException } from '../../../common/domain-exception.js';
import { toSatang } from '../../../common/money.js';
import type { IEventSaleFields, ITicketCounts } from '../domain/events.types.js';

/**
 * Ticket-sale settings on the event form (ticketing T①, BRIEF-140 P-4). The keys are optional so the
 * current editor keeps working: absent on PATCH keeps the stored value, absent on create means none.
 * The rules run on the merged values (stored + body), because a PATCH may send only one of a pair.
 */

// The DB defaults (`event.max_per_order` / `max_per_phone`), used for the check on create.
const NO_SALE: IEventSaleFields = {
  ticketPrice: null,
  earlyBirdPrice: null,
  earlyBirdUntil: null,
  capacity: null,
  maxPerOrder: 6,
  maxPerPhone: 10,
};

/** The sale fields to save for this body: `stored` is the locked row on PATCH, null on create. */
export function resolveSaleFields(input: EventWrite, stored: IEventSaleFields | null): IEventSaleFields {
  verifyOpenHasNoSale(input);
  const merged = mergeSaleFields(input, stored ?? NO_SALE);
  verifySaleRules(merged, new Date(input.startsAt));
  return merged;
}

/** Seats can never drop below tickets sold plus seats held right now (`seatsErr`, CD-20). */
export function verifyCapacityCoversSales(capacity: number, counts: ITicketCounts): void {
  const minimum = counts.sold + counts.held;
  if (capacity >= minimum) return;
  throw new DomainException(
    'VALIDATION_ERROR',
    `ต้องไม่น้อยกว่า ${minimum} (ขายแล้ว ${counts.sold} + ถือที่อยู่ ${counts.held})`,
    400,
    { field: 'capacity', minimum, sold: counts.sold, held: counts.held },
  );
}

/** An `open` event sells no tickets: a price, early bird or seat count in its body is refused. */
function verifyOpenHasNoSale(input: EventWrite): void {
  if (input.kind !== 'open') return;
  const saleValues = [input.ticketPrice, input.earlyBirdPrice, input.earlyBirdUntil, input.capacity];
  if (saleValues.every((value) => value === undefined || value === null)) return;
  throw invalid('อีเวนต์เปิดปกติไม่มีการขายตั๋ว');
}

/** A body switched to `open` drops price, early bird and seats whatever is stored; the caps are kept, unused. */
function mergeSaleFields(input: EventWrite, base: IEventSaleFields): IEventSaleFields {
  const isOpen = input.kind === 'open';
  const earlyBirdUntil = input.earlyBirdUntil === undefined ? base.earlyBirdUntil : toDate(input.earlyBirdUntil);
  return {
    ticketPrice: isOpen ? null : keep(input.ticketPrice, base.ticketPrice),
    earlyBirdPrice: isOpen ? null : keep(input.earlyBirdPrice, base.earlyBirdPrice),
    earlyBirdUntil: isOpen ? null : earlyBirdUntil,
    capacity: isOpen ? null : keep(input.capacity, base.capacity),
    maxPerOrder: keep(input.maxPerOrder, base.maxPerOrder),
    maxPerPhone: keep(input.maxPerPhone, base.maxPerPhone),
  };
}

function verifySaleRules(sale: IEventSaleFields, startsAt: Date): void {
  if ((sale.earlyBirdPrice === null) !== (sale.earlyBirdUntil === null)) {
    throw invalid('ใส่ราคา early bird และวันสิ้นสุดให้ครบ');
  }
  if (sale.earlyBirdPrice !== null && !isBelow(sale.earlyBirdPrice, sale.ticketPrice)) {
    throw invalid('ราคา early bird ต้องน้อยกว่าราคาปกติ');
  }
  if (sale.earlyBirdUntil !== null && sale.earlyBirdUntil >= startsAt) throw invalid('early bird ต้องจบก่อนวันงาน');
  if (sale.maxPerOrder > sale.maxPerPhone) throw invalid('สูงสุดต่อครั้งต้องไม่เกินสูงสุดต่อเบอร์');
}

/** An early bird needs a regular price to be below. */
function isBelow(earlyBirdPrice: string, ticketPrice: string | null): boolean {
  return ticketPrice !== null && toSatang(earlyBirdPrice) < toSatang(ticketPrice);
}

function keep<T>(sent: T | undefined, stored: T): T {
  return sent === undefined ? stored : sent;
}

function toDate(value: string | null): Date | null {
  return value === null ? null : new Date(value);
}

function invalid(message: string): DomainException {
  return new DomainException('VALIDATION_ERROR', message, 400);
}
