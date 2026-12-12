import type { Ticket, TicketList } from '@bar/contracts';
import { orderTag } from './copy';

export interface ChangeNotice {
  variant: 'warning' | 'default';
  label: string;
  description?: string;
}

/**
 * R12: an issue the phone sent to the POS came back as กำลังเตรียม — the POS fixed it. Names the
 * lines the POS cancelled after the escalation (`at > escalatedAt`, not "new since `before`": a cancel
 * that reached the phone before the resume still belongs to this fix).
 */
function posFixedNotice(before: Ticket, after: Ticket): ChangeNotice | null {
  const escalatedAt = before.status === 'issue' ? before.issue?.escalatedAt : null;
  if (!escalatedAt || after.status !== 'accepted') return null;
  const escalatedMs = Date.parse(escalatedAt);
  const cancelled = after.items.filter(
    (l) => l.cancellation?.system === false && Date.parse(l.cancellation.at) > escalatedMs,
  );
  const label = `POS แก้ ${orderTag(after.orderNumber)} แล้ว`;
  if (cancelled.length === 0) return { variant: 'default', label };
  const names = cancelled.map((l) => l.name).join(', ');
  return { variant: 'default', label, description: `${names} ถูกยกเลิก — แจ้งลูกค้าโต๊ะ ${after.seat.label}` };
}

/**
 * The only place that decides the POS-fixed Toast (brief §2, R12). Pure: it compares two queue
 * snapshots, so the same data twice yields nothing — a change is a difference between `before` and
 * `after`. Sold-out notices come from the `menu.availability_changed` payload instead (H3).
 */
export function changeNotices(before: TicketList | undefined, after: TicketList): ChangeNotice[] {
  if (!before) return [];
  const previous = new Map(before.items.map((t) => [t.id, t]));
  return after.items.flatMap((ticket) => {
    const prior = previous.get(ticket.id);
    const notice = prior ? posFixedNotice(prior, ticket) : null;
    return notice ? [notice] : [];
  });
}
