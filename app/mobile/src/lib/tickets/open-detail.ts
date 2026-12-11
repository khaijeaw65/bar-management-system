import { router } from 'expo-router';
import type { Ticket } from '@bar/contracts';

/** Detail route `ticket/[ticketId]` with `orderId` as a search param (brief §7 Pre-decided). */
export function openTicketDetail(ticket: Pick<Ticket, 'id' | 'orderId'>): void {
  router.push({ pathname: '/ticket/[ticketId]', params: { ticketId: ticket.id, orderId: ticket.orderId } });
}
