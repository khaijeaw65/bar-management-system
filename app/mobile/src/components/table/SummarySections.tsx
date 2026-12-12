import { Pressable, Text, View } from 'react-native';
import type { Ticket } from '@bar/contracts';
import { formatClock } from '../../lib/utils';
import { orderTag } from '../../lib/tickets/copy';
import { TABLES_COPY } from '../../lib/tables/copy';
import { OrderItemLines } from '../order/OrderItemLines';
import { TicketStatusChip } from '../order/TicketStatusChip';

type ServedTicket = Ticket & { sentAt: string };

/** The server sets `sentAt` in the same transition that makes a ticket `sent` (charge tickets never list). */
function isServed(t: Ticket): t is ServedTicket {
  return t.status === 'sent' && t.sentAt !== null;
}

/** ยังไม่เสิร์ฟ = every ticket not yet sent (oldest first); เสิร์ฟแล้ว = sent, newest first (CD-08 §9). */
function splitVisitTickets(items: readonly Ticket[]) {
  const waiting = items
    .filter((t) => t.status !== 'sent' && t.status !== 'cancelled')
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const served = items.filter(isServed).sort((a, b) => b.sentAt.localeCompare(a.sentAt));
  return { waiting, served };
}

function servedLine(ticket: ServedTicket): string {
  return `${orderTag(ticket.orderNumber)} · เสิร์ฟ ${formatClock(ticket.sentAt)} น.`;
}

/** A row opens that ticket's detail (BRIEF-060 H8). No button role: the sheet stays a summary. */
type OpenTicket = (ticket: Ticket) => void;

function WaitingRow({ ticket, onOpen }: Readonly<{ ticket: Ticket; onOpen: OpenTicket }>) {
  return (
    <Pressable
      testID={`summary-waiting-${ticket.orderNumber}`}
      className="bg-surface-card border border-line rounded-xl p-3 gap-1"
      onPress={() => onOpen(ticket)}
    >
      <View className="flex-row items-center gap-2">
        <Text className="text-base font-bold text-text-body font-sans">{orderTag(ticket.orderNumber)}</Text>
        <TicketStatusChip ticket={ticket} />
      </View>
      <OrderItemLines items={ticket.items} />
    </Pressable>
  );
}

function ServedRow({ ticket, onOpen }: Readonly<{ ticket: ServedTicket; onOpen: OpenTicket }>) {
  return (
    <Pressable
      testID={`summary-served-${ticket.orderNumber}`}
      className="border-b border-line-hairline py-2 gap-1"
      onPress={() => onOpen(ticket)}
    >
      <Text className="text-sm font-semibold text-text-muted font-sans">{servedLine(ticket)}</Text>
      <OrderItemLines items={ticket.items} />
    </Pressable>
  );
}

export function SummarySections({ tickets, onOpen }: Readonly<{ tickets: readonly Ticket[]; onOpen: OpenTicket }>) {
  const { waiting, served } = splitVisitTickets(tickets);
  return (
    <View className="gap-4">
      <View className="gap-2">
        <Text className="text-base font-semibold text-text-body font-sans">{TABLES_COPY.waiting}</Text>
        {waiting.length === 0 ? (
          <Text className="text-sm text-text-faint font-sans">{TABLES_COPY.nothingWaiting}</Text>
        ) : (
          waiting.map((t) => <WaitingRow key={t.id} ticket={t} onOpen={onOpen} />)
        )}
      </View>
      {served.length > 0 && (
        <View className="gap-1">
          <Text className="text-base font-semibold text-text-body font-sans">{TABLES_COPY.served}</Text>
          {served.map((t) => (
            <ServedRow key={t.id} ticket={t} onOpen={onOpen} />
          ))}
        </View>
      )}
    </View>
  );
}
