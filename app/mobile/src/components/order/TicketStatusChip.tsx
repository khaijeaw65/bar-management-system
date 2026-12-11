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

/** "กำลังเตรียม · บีม" — the acceptor's name rides on the accepted chip (R14). */
function chipLabel(ticket: Ticket): string {
  const base = STATUS_MAP[ticket.status].label;
  return ticket.status === 'accepted' && ticket.acceptedBy ? `${base} · ${ticket.acceptedBy.displayName}` : base;
}

/** Ticket status chip — same labels on the queue card and the table summary (CD-00 §2). */
export function TicketStatusChip({ ticket }: Readonly<{ ticket: Ticket }>) {
  const meta = STATUS_MAP[ticket.status];
  return (
    <Chip testID={`ticket-status-${ticket.id}`} className={`px-2 py-0.5 rounded-full ${meta.bgClass}`}>
      <Chip.Label className={`text-xs font-semibold font-sans ${meta.textClass}`}>{chipLabel(ticket)}</Chip.Label>
    </Chip>
  );
}
