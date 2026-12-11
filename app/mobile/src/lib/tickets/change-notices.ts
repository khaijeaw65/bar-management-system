import type { OrderLine, Ticket, TicketList } from '@bar/contracts';
import { orderTag } from './copy';
import { STATION_LABEL, splitOrderIds } from './seat-line';

export interface ChangeNotice {
  variant: 'warning' | 'default';
  label: string;
  description?: string;
}

/** Lines of `after` that were active in `before` and are cancelled now. */
function newlyCancelled(before: Ticket, after: Ticket): OrderLine[] {
  const wasActive = new Set(before.items.filter((l) => l.cancelledAt === null).map((l) => l.id));
  return after.items.filter((l) => l.cancelledAt !== null && wasActive.has(l.id));
}

/**
 * DR-014 #3 / CD-08 §6: the system cancelled waiting lines because the item sold out — one Toast per
 * item, "{item} หมด — ยกเลิกอัตโนมัติ {n} รายการ" / "#{n} · {station} · แจ้งลูกค้าโต๊ะ {seat}" —
 * the station only on a split order (R18), as on the card.
 */
function soldOutNotices(ticket: Ticket, cancelled: OrderLine[], isSplit: boolean): ChangeNotice[] {
  const counts = new Map<string, number>();
  for (const line of cancelled.filter((l) => l.cancellation?.system === true)) {
    counts.set(line.name, (counts.get(line.name) ?? 0) + 1);
  }
  const where = [orderTag(ticket.orderNumber), isSplit && ticket.station ? STATION_LABEL[ticket.station] : null]
    .filter((part) => part !== null)
    .concat(`แจ้งลูกค้าโต๊ะ ${ticket.seat.label}`)
    .join(' · ');
  return [...counts].map(([name, n]) => ({
    variant: 'warning',
    label: `${name} หมด — ยกเลิกอัตโนมัติ ${n} รายการ`,
    description: where,
  }));
}

/** R12: an issue the phone sent to the POS came back as กำลังเตรียม — the POS resolved it. */
function posResolvedNotice(before: Ticket, after: Ticket, cancelled: OrderLine[]): ChangeNotice | null {
  const escalated = before.status === 'issue' && Boolean(before.issue?.escalatedAt);
  if (!escalated || after.status !== 'accepted') return null;
  const label = `POS แก้ ${orderTag(after.orderNumber)} แล้ว`;
  if (cancelled.length === 0) return { variant: 'default', label };
  const names = cancelled.map((l) => l.name).join(', ');
  return { variant: 'default', label, description: `${names} ถูกยกเลิก — แจ้งลูกค้าโต๊ะ ${after.seat.label}` };
}

/**
 * The only place that decides the queue-change Toasts (brief §6). Pure: it compares two queue
 * snapshots, so the same refetch twice yields nothing the second time — a change is a difference
 * between `before` and `after`, never a property of `after` alone.
 * `departed` = the final state of tickets that left the queue (B2: a sold-out on a ticket's last
 * waiting line cancels the whole ticket, so it is no longer in `after`).
 */
export function changeNotices(
  before: TicketList | undefined,
  after: TicketList,
  departed: readonly Ticket[] = [],
): ChangeNotice[] {
  if (!before) return [];
  const previous = new Map(before.items.map((t) => [t.id, t]));
  const current = [...after.items, ...departed];
  const split = splitOrderIds(current);
  return current.flatMap((ticket) => {
    const prior = previous.get(ticket.id);
    if (!prior) return [];
    const cancelled = newlyCancelled(prior, ticket);
    const resolved = posResolvedNotice(prior, ticket, cancelled);
    return [...soldOutNotices(ticket, cancelled, split.has(ticket.orderId)), ...(resolved ? [resolved] : [])];
  });
}

/**
 * Tickets that were waiting (`pending`) and are no longer in the queue. Sold-out voids lines only on
 * pending tickets (backend `sold-out.service.ts`), so these are the only ones whose final state can
 * hold a new system cancel — a colleague's "เสิร์ฟแล้ว" moves accepted / ready tickets, never these.
 */
export function departedPending(before: TicketList | undefined, after: TicketList): Ticket[] {
  if (!before) return [];
  const still = new Set(after.items.map((t) => t.id));
  return before.items.filter((t) => t.status === 'pending' && !still.has(t.id));
}
