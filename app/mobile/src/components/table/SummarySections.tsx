import { Text, View } from 'react-native';
import type { Ticket } from '@bar/contracts';
import { formatClock } from '../../lib/utils';
import { orderTag } from '../../lib/tickets/copy';
import { TABLES_COPY } from '../../lib/tables/copy';
import { OrderItemLines } from '../order/OrderItemLines';
import { TicketStatusChip } from '../order/TicketStatusChip';

/** ยังไม่เสิร์ฟ = every ticket not yet sent (oldest first); เสิร์ฟแล้ว = sent, newest first (CD-08 §9). */
export function splitVisitTickets(items: readonly Ticket[]) {
  const waiting = items
    .filter((t) => t.status !== 'sent' && t.status !== 'cancelled')
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const served = items
    .filter((t) => t.status === 'sent')
    .sort((a, b) => (b.sentAt ?? b.updatedAt).localeCompare(a.sentAt ?? a.updatedAt));
  return { waiting, served };
}

function servedLine(ticket: Ticket): string {
  // `sentAt` is set on every sent ticket; `updatedAt` is the same moment for a ticket that cannot change again.
  return `${orderTag(ticket.orderNumber)} · เสิร์ฟ ${formatClock(ticket.sentAt ?? ticket.updatedAt)} น.`;
}

function WaitingRow({ ticket }: Readonly<{ ticket: Ticket }>) {
  return (
    <View testID={`summary-waiting-${ticket.orderNumber}`} className="bg-surface-card border border-line rounded-xl p-3 gap-1">
      <View className="flex-row items-center gap-2">
        <Text className="text-base font-bold text-text-body font-sans">{orderTag(ticket.orderNumber)}</Text>
        <TicketStatusChip ticket={ticket} />
      </View>
      <OrderItemLines items={ticket.items} />
    </View>
  );
}

function ServedRow({ ticket }: Readonly<{ ticket: Ticket }>) {
  return (
    <View testID={`summary-served-${ticket.orderNumber}`} className="border-b border-line-hairline py-2 gap-1">
      <Text className="text-sm font-semibold text-text-muted font-sans">{servedLine(ticket)}</Text>
      <OrderItemLines items={ticket.items} />
    </View>
  );
}

export function SummarySections({ tickets }: Readonly<{ tickets: readonly Ticket[] }>) {
  const { waiting, served } = splitVisitTickets(tickets);
  return (
    <View className="gap-4">
      <View className="gap-2">
        <Text className="text-base font-semibold text-text-body font-sans">{TABLES_COPY.waiting}</Text>
        {waiting.length === 0 ? (
          <Text className="text-sm text-text-faint font-sans">{TABLES_COPY.nothingWaiting}</Text>
        ) : (
          waiting.map((t) => <WaitingRow key={t.id} ticket={t} />)
        )}
      </View>
      {served.length > 0 && (
        <View className="gap-1">
          <Text className="text-base font-semibold text-text-body font-sans">{TABLES_COPY.served}</Text>
          {served.map((t) => (
            <ServedRow key={t.id} ticket={t} />
          ))}
        </View>
      )}
    </View>
  );
}
