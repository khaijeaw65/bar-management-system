import { useMemo } from 'react';
import { View, Text, FlatList, RefreshControl } from 'react-native';
import { Button } from 'heroui-native';
import type { Ticket } from '@bar/contracts';
import { OrderCard } from './OrderCard';
import { TicketActionButton } from './TicketActionButton';
import { splitOrderIds } from '../../lib/tickets/seat-line';
import { openTicketDetail } from '../../lib/tickets/open-detail';
import { ISSUE_COPY } from '../../lib/tickets/issue-copy';

export interface QueueListProps {
  /** Cards to show (after the filter). */
  tickets: Ticket[];
  /** Every ticket in the queue — split detection must not depend on the filter. */
  allTickets: Ticket[];
  highlighted: ReadonlySet<string>;
  /** Venue mode, or null while unknown (no buttons until known). */
  kitchenOn: boolean | null;
  canAct: boolean;
  isRefetching: boolean;
  onRefresh: () => void;
}

/** "ดูปัญหา" on an issue card opens detail, where the issue is resolved (M4, CD-08 §6). */
function ViewIssueButton({ ticket }: Readonly<{ ticket: Ticket }>) {
  return (
    <Button
      testID={`ticket-view-issue-${ticket.id}`}
      variant="secondary"
      size="md"
      className="self-start max-w-[190px] min-h-[44px] mt-1 px-5 rounded-xl"
      onPress={() => openTicketDetail(ticket)}
    >
      <Button.Label className="text-sm font-semibold font-sans">{ISSUE_COPY.viewIssue}</Button.Label>
    </Button>
  );
}

function cardFooter(ticket: Ticket, canAct: boolean, kitchenOn: boolean | null) {
  if (ticket.status === 'issue') return <ViewIssueButton ticket={ticket} />;
  return canAct && kitchenOn !== null ? <TicketActionButton ticket={ticket} kitchenOn={kitchenOn} /> : null;
}

export function QueueList({ tickets, allTickets, highlighted, kitchenOn, canAct, isRefetching, onRefresh }: Readonly<QueueListProps>) {
  const split = useMemo(() => splitOrderIds(allTickets), [allTickets]);

  return (
    <FlatList
      data={tickets}
      keyExtractor={(item) => item.id}
      renderItem={({ item }) => (
        <OrderCard
          ticket={item}
          isSplit={split.has(item.orderId)}
          highlighted={highlighted.has(item.id)}
          footer={cardFooter(item, canAct, kitchenOn)}
          onPress={() => openTicketDetail(item)}
        />
      )}
      contentContainerClassName="p-4 gap-3 pb-40"
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={onRefresh} />}
      ListEmptyComponent={
        <View className="py-20 items-center justify-center">
          <Text className="text-sm text-text-faint font-sans">ยังไม่มีออเดอร์</Text>
        </View>
      }
    />
  );
}
