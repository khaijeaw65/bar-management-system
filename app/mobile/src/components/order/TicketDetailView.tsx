import { useState } from 'react';
import { FlatList, Text, View } from 'react-native';
import { Alert, Button, Skeleton } from 'heroui-native';
import { router } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { useCSSVariable } from 'uniwind';
import type { Ticket } from '@bar/contracts';
import { useTicketDetail } from '../../hooks/useTicketDetail';
import { useMyPermissions } from '../../hooks/useMyPermissions';
import { useVenue } from '../../hooks/useVenue';
import { orderTag } from '../../lib/tickets/copy';
import { seatLine } from '../../lib/tickets/seat-line';
import { ISSUE_COPY, lineSummary } from '../../lib/tickets/issue-copy';
import { TicketStatusChip } from './TicketStatusChip';
import { DetailLine } from './DetailLine';
import { DetailFooter } from './DetailFooter';
import { IssueAlert } from './IssueAlert';
import { IssueSheet } from './IssueSheet';

function BackBar() {
  const color = useCSSVariable('--text-body');
  return (
    <View className="pt-12 px-2 pb-2 bg-bg-app border-b border-line">
      <Button testID="detail-back" variant="ghost" className="self-start min-h-[44px]" onPress={() => router.back()}>
        <ChevronLeft size={20} color={typeof color === 'string' ? color : undefined} />
        <Button.Label className="font-semibold font-sans">ออเดอร์</Button.Label>
      </Button>
    </View>
  );
}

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

function LoadState({ isError, onRetry }: Readonly<{ isError: boolean; onRetry?: () => void }>) {
  if (!isError) {
    return (
      <View testID="detail-loading" className="p-4 gap-3">
        {[1, 2, 3].map((i) => (
          <Skeleton key={i} isLoading className="h-20 rounded-xl bg-surface-card" />
        ))}
      </View>
    );
  }
  return (
    <View className="flex-1 justify-center items-center p-6 gap-4">
      <Alert status="danger" className="w-full">
        <Alert.Content>
          <Alert.Title className="text-sm font-sans">{ISSUE_COPY.loadFailed}</Alert.Title>
        </Alert.Content>
      </Alert>
      {onRetry ? (
        <Button variant="secondary" className="min-h-[44px] px-6 rounded-xl" onPress={onRetry}>
          <Button.Label className="text-sm font-semibold font-sans">{ISSUE_COPY.retry}</Button.Label>
        </Button>
      ) : null}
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
      <BackBar />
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
        <LoadState isError={isError} onRetry={retry} />
      )}
    </View>
  );
}

/** A link without a valid ticket / order id: nothing to fetch or retry, only the way back. */
export function TicketDetailUnavailable() {
  return (
    <View className="flex-1 bg-bg-app">
      <BackBar />
      <LoadState isError />
    </View>
  );
}
