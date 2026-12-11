import type { DeepPartial } from 'typeorm';
import type { NewTicket, PricedLine, TicketBucket } from '../../domain/order.types.js';
import type { OrderItem } from './order-item.entity.js';
import type { OrderTicket } from './order-ticket.entity.js';

// Row values for a new order (split from order.typeorm-repository.ts to keep it under NEST-70 when BRIEF-087
// made insert return its line ids). Charge tickets are born `sent`: nobody makes a service charge.
export function ticketValues(orderId: string, ticket: NewTicket, placedAt: Date): DeepPartial<OrderTicket> {
  const charge = ticket.bucket === 'charge';
  return {
    orderId,
    station: stationColumn(ticket.bucket),
    status: charge ? 'sent' : 'pending',
    sentAt: charge ? placedAt : null,
    issueReason: null,
    issueItemId: null,
    issueNote: null,
    issueReportedBy: null,
    issueEscalatedAt: null,
  };
}

export function itemValues(ticketId: string, line: PricedLine): DeepPartial<OrderItem> {
  return {
    ticketId,
    menuItemVariantId: line.variantId,
    itemNameSnapshot: line.itemName,
    variantNameSnapshot: line.variantName,
    lineNo: line.lineNo,
    quantity: line.quantity,
    unitPriceSnapshot: line.unitPrice,
    orderedByName: line.orderedByName,
    notes: line.notes,
    cancelledAt: null,
    cancelledBy: null,
    cancelReason: null,
    cancelNote: null,
    cancelKind: null,
    approvedBy: null,
  };
}

function stationColumn(bucket: TicketBucket): 'bar' | 'food' | null {
  if (bucket === 'bar' || bucket === 'food') return bucket;
  return null;
}
