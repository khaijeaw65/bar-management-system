import type { OrderLine, Ticket, TicketList } from '@bar/contracts';
import { orderTag } from './copy';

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

/** DR-014 #3 / queue·11: the system cancelled a waiting line because the item sold out. */
function soldOutNotices(ticket: Ticket, cancelled: OrderLine[]): ChangeNotice[] {
  return cancelled
    .filter((l) => l.cancellation?.system === true)
    .map((l) => ({
      variant: 'warning',
      label: `แจ้งลูกค้าโต๊ะ ${ticket.seat.label}`,
      description: `${l.name} · ของหมด (อัตโนมัติ)`,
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
 */
export function changeNotices(before: TicketList | undefined, after: TicketList): ChangeNotice[] {
  if (!before) return [];
  const previous = new Map(before.items.map((t) => [t.id, t]));
  return after.items.flatMap((ticket) => {
    const prior = previous.get(ticket.id);
    if (!prior) return [];
    const cancelled = newlyCancelled(prior, ticket);
    const resolved = posResolvedNotice(prior, ticket, cancelled);
    return [...soldOutNotices(ticket, cancelled), ...(resolved ? [resolved] : [])];
  });
}
