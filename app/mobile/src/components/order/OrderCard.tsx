import type { ReactNode } from 'react';
import { View, Text, Pressable } from 'react-native';
import { Card } from 'heroui-native';
import type { Ticket } from '@bar/contracts';
import { timeAgo } from '../../lib/utils';
import { orderTag } from '../../lib/tickets/copy';
import { seatLine } from '../../lib/tickets/seat-line';
import { OrderItemLines } from './OrderItemLines';
import { TicketStatusChip } from './TicketStatusChip';

export interface OrderCardProps {
  ticket: Ticket;
  /** The order has more than one ticket in the list → show the station (R18). */
  isSplit: boolean;
  /** New order just arrived (queue·5). */
  highlighted?: boolean;
  /** Status button or read-only line, bottom-left (R7). */
  footer?: ReactNode;
  /** Card tap outside its button opens detail (CD-08 §9 card tap). */
  onPress?: () => void;
}

export function OrderCard({ ticket, isSplit, highlighted = false, footer, onPress }: Readonly<OrderCardProps>) {
  const seat = seatLine(ticket, isSplit);

  // RN: the inner button is its own Pressable, so its press never reaches this one (CD-08 §9).
  return (
    <Pressable
      testID={`order-card-press-${ticket.id}`}
      accessibilityRole="button"
      accessibilityLabel={`${orderTag(ticket.orderNumber)} ${seat}`}
      onPress={onPress}
    >
      <Card
        testID={highlighted ? 'order-card-highlighted' : 'order-card'}
        className={`border p-4 rounded-xl gap-2 ${
          highlighted ? 'bg-accent-soft border-accent' : 'bg-surface-card border-line'
        }`}
      >
        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center gap-2 flex-shrink">
            <Text className="text-base font-bold text-text-body font-sans">{orderTag(ticket.orderNumber)}</Text>
            <TicketStatusChip ticket={ticket} testID={`ticket-status-${ticket.id}`} />
          </View>
          <Text className="text-sm text-text-muted font-sans">{timeAgo(ticket.createdAt)}</Text>
        </View>

        <Text numberOfLines={1} className="text-sm font-medium text-text-muted font-sans">
          {seat}
        </Text>

        <OrderItemLines items={ticket.items} />

        {footer}
      </Card>
    </Pressable>
  );
}
