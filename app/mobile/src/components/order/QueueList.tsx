import { useMemo } from 'react';
import { View, Text, FlatList, RefreshControl } from 'react-native';
import { Button } from 'heroui-native';
import type { Ticket } from '@bar/contracts';
import { OrderCard } from './OrderCard';
import { TicketActionButton } from './TicketActionButton';
import { splitOrderIds } from '../../lib/tickets/seat-line';
import { openTicketDetail } from '../../lib/tickets/open-detail';
import { ISSUE_COPY } from '../../lib/tickets/issue-copy';
import { ACTION_LABEL, nextAction } from '../../lib/tickets/next-action';
import { useTicketAction } from '../../hooks/useTicketAction';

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
      testID={`ticket-issue-${ticket.id}`}
      variant="secondary"
      size="md"
      className="self-start max-w-[190px] min-h-[44px] mt-1 px-5 rounded-xl"
      onPress={() => openTicketDetail(ticket)}
    >
      <Button.Label className="text-sm font-semibold font-sans">{ISSUE_COPY.viewIssue}</Button.Label>
    </Button>
  );
}

interface QueueCardProps {
  ticket: Ticket;
  isSplit: boolean;
  highlighted: boolean;
  kitchenOn: boolean | null;
  canAct: boolean;
}

/** One card with its one status step: the button and the card's screen-reader action share one mutation. */
function QueueCard({ ticket, isSplit, highlighted, kitchenOn, canAct }: Readonly<QueueCardProps>) {
  const { mutate, isPending } = useTicketAction(ticket.id);
  const action = canAct && kitchenOn !== null ? nextAction(ticket, kitchenOn) : null;
  const run = () => {
    if (action && !isPending) mutate(action);
  };
  let footer = null;
  if (ticket.status === 'issue') footer = <ViewIssueButton ticket={ticket} />;
  else if (action) footer = <TicketActionButton ticket={ticket} action={action} isPending={isPending} onPress={run} />;
  return (
    <OrderCard
      ticket={ticket}
      isSplit={isSplit}
      highlighted={highlighted}
      footer={footer}
      onPress={() => openTicketDetail(ticket)}
      statusAction={action ? { label: ACTION_LABEL[action], run } : undefined}
    />
  );
}

export function QueueList({ tickets, allTickets, highlighted, kitchenOn, canAct, isRefetching, onRefresh }: Readonly<QueueListProps>) {
  const split = useMemo(() => splitOrderIds(allTickets), [allTickets]);

  return (
    <FlatList
      data={tickets}
      keyExtractor={(item) => item.id}
      renderItem={({ item }) => (
        <QueueCard
          ticket={item}
          isSplit={split.has(item.orderId)}
          highlighted={highlighted.has(item.id)}
          kitchenOn={kitchenOn}
          canAct={canAct}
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
