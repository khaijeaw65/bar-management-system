import { useState } from 'react';
import { FlatList, Text, View } from 'react-native';
import type { Ticket } from '@bar/contracts';
import { useTicketDetail } from '../../hooks/useTicketDetail';
import { useMyPermissions } from '../../hooks/useMyPermissions';
import { useVenue } from '../../hooks/useVenue';
import { orderTag } from '../../lib/tickets/copy';
import { seatLine } from '../../lib/tickets/seat-line';
import { lineSummary } from '../../lib/tickets/issue-copy';
import { TicketStatusChip } from './TicketStatusChip';
import { DetailLine } from './DetailLine';
import { DetailFooter } from './DetailFooter';
import { IssueAlert } from './IssueAlert';
import { IssueSheet } from './IssueSheet';
import { DetailBackBar } from './DetailBackBar';
import { DetailLoadState } from './DetailLoadState';

function Header({ ticket, isSplit }: Readonly<{ ticket: Ticket; isSplit: boolean }>) {
  return (
    <View className="gap-1 pb-3">
      <View className="flex-row items-center justify-between">
        <Text className="text-2xl font-bold text-text-body font-sans">{orderTag(ticket.orderNumber)}</Text>
        <TicketStatusChip ticket={ticket} testID="detail-status" size="lg" />
      </View>
      <Text className="text-base font-medium text-text-muted font-sans">{seatLine(ticket, isSplit)}</Text>
      <Text className="text-sm text-text-faint font-sans">{lineSummary(ticket.items)}</Text>
      <IssueAlert ticket={ticket} />
    </View>
  );
}

/** Ticket detail (CD-08 detail·1–14, issue·2–3): lines scroll under a fixed back bar and footer. */
export function TicketDetailView({ ticketId, orderId }: Readonly<{ ticketId: string; orderId: string }>) {
  const { ticket, isSplit, isError, retry } = useTicketDetail(ticketId, orderId);
  const permissions = useMyPermissions();
  const venue = useVenue();
  const [reporting, setReporting] = useState(false);

  return (
    <View className="flex-1 bg-bg-app">
      <DetailBackBar />
      {ticket ? (
        <>
          <FlatList
            data={ticket.items}
            keyExtractor={(l) => l.id}
            renderItem={({ item }) => <DetailLine line={item} />}
            ListHeaderComponent={<Header ticket={ticket} isSplit={isSplit} />}
            contentContainerClassName="p-4 gap-2 pb-[120px]"
          />
          <DetailFooter
            ticket={ticket}
            canAct={permissions.canUpdateStatus}
            readOnly={permissions.isSuccess && !permissions.canUpdateStatus}
            kitchenOn={venue.data ? venue.data.kitchenDisplayEnabled : null}
            onReport={() => setReporting(true)}
          />
          <IssueSheet ticket={ticket} visible={reporting} onClose={() => setReporting(false)} />
        </>
      ) : (
        <DetailLoadState isError={isError} onRetry={retry} />
      )}
    </View>
  );
}
