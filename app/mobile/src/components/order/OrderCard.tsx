import type { ReactNode } from 'react';
import { View, Text, Pressable } from 'react-native';
import { Card } from 'heroui-native';
import type { Ticket } from '@bar/contracts';
import { timeAgo } from '../../lib/utils';
import { orderTag } from '../../lib/tickets/copy';
import { seatLine } from '../../lib/tickets/seat-line';
import { OrderItemLines } from './OrderItemLines';
import { TicketStatusChip, statusLabel } from './TicketStatusChip';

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
  /** The footer's status step, offered to screen readers as a card action (CD-08 §9). */
  statusAction?: { label: string; run: () => void };
}

/** "#0044 · T3 · กำลังเตรียม · 1× ช้างดราฟต์, 2× โมฮิโต้" — what a screen reader says for the whole card. */
function cardLabel(ticket: Ticket, seat: string): string {
  const lines = ticket.items.filter((l) => l.cancelledAt === null).map((l) => `${l.quantity}× ${l.name}`);
  return [orderTag(ticket.orderNumber), seat, statusLabel(ticket), lines.join(', ')].filter(Boolean).join(' · ');
}

export function OrderCard({ ticket, isSplit, highlighted = false, footer, onPress, statusAction }: Readonly<OrderCardProps>) {
  const seat = seatLine(ticket, isSplit);
  // The card is one accessible element, so TalkBack cannot reach the inner button on its own: offer its step as an action.
  const actions = statusAction ? [{ name: 'activate' }, { name: 'status', label: statusAction.label }] : [{ name: 'activate' }];
  const onAction = (name: string) => {
    if (name === 'status') statusAction?.run();
    else onPress?.();
  };

  // RN: the inner button is its own Pressable, so its press never reaches this one (CD-08 §9).
  return (
    <Pressable
      testID={`order-card-press-${ticket.id}`}
      accessibilityRole="button"
      accessibilityLabel={cardLabel(ticket, seat)}
      accessibilityActions={actions}
      onAccessibilityAction={(e) => onAction(e.nativeEvent.actionName)}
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
            <TicketStatusChip ticket={ticket} />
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
