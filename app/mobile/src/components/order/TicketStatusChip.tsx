import { Chip } from 'heroui-native';
import type { Ticket } from '@bar/contracts';

type TicketStatus = Ticket['status'];

interface StatusMeta {
  label: string;
  bgClass: string;
  textClass: string;
}

const STATUS_MAP: Record<TicketStatus, StatusMeta> = {
  pending: { label: 'ใหม่', bgClass: 'bg-status-new-bg', textClass: 'text-status-new-fg' },
  accepted: { label: 'กำลังเตรียม', bgClass: 'bg-status-making-bg', textClass: 'text-status-making-fg' },
  ready: { label: 'พร้อมเสิร์ฟ', bgClass: 'bg-status-served-bg', textClass: 'text-status-served-fg' },
  issue: { label: 'มีปัญหา', bgClass: 'bg-status-void-bg', textClass: 'text-status-void-fg' },
  sent: { label: 'เสิร์ฟแล้ว', bgClass: 'bg-status-neutral-bg', textClass: 'text-status-neutral-fg' },
  cancelled: { label: 'ยกเลิก', bgClass: 'bg-status-void-bg', textClass: 'text-status-void-fg' },
};

/** "กำลังเตรียม · บีม" — the acceptor's name rides on the accepted chip (R14). Also read by the card's screen-reader label. */
export function statusLabel(ticket: Pick<Ticket, 'status' | 'acceptedBy'>): string {
  const base = STATUS_MAP[ticket.status].label;
  return ticket.status === 'accepted' && ticket.acceptedBy ? `${base} · ${ticket.acceptedBy.displayName}` : base;
}

export interface TicketStatusChipProps {
  ticket: Pick<Ticket, 'id' | 'status' | 'acceptedBy'>;
  /** Defaults to `ticket-status-<id>` (queue card, table summary). */
  testID?: string;
  /** Detail uses the large chip (CD-08 detail header). */
  size?: 'sm' | 'lg';
}

/** Ticket status chip, same labels as the web (CD-00 §2). */
export function TicketStatusChip({ ticket, testID = `ticket-status-${ticket.id}`, size = 'sm' }: Readonly<TicketStatusChipProps>) {
  const meta = STATUS_MAP[ticket.status];
  const pad = size === 'lg' ? 'px-3 py-1' : 'px-2 py-0.5';
  const text = size === 'lg' ? 'text-sm' : 'text-xs';
  return (
    <Chip testID={testID} className={`${pad} rounded-full ${meta.bgClass}`}>
      <Chip.Label className={`${text} font-semibold font-sans ${meta.textClass}`}>{statusLabel(ticket)}</Chip.Label>
    </Chip>
  );
}
