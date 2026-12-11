import type { ItemType, KitchenStation, OrderStatus, TableSeatKind } from '@bar/contracts';

export interface ChosenModifier {
  optionId: string;
  name: string;
  priceDelta: string;
}

export interface PricedLine {
  /** 1 … n in the request order, kept across the split into tickets. */
  lineNo: number;
  variantId: string;
  menuItemId: string;
  quantity: number;
  itemName: string;
  variantName: string;
  itemType: ItemType;
  kitchenTag: KitchenStation | null;
  unitPrice: string;
  orderedByName: string | null;
  notes: string | null;
  modifiers: ChosenModifier[];
}

export type TicketBucket = 'bar' | 'food' | 'charge';

export interface NewTicket {
  bucket: TicketBucket;
  lines: PricedLine[];
}

export interface NewOrder {
  visitId: string;
  orderNumber: number;
  businessDate: string;
  tickets: NewTicket[];
  placedAt: Date;
  /** NULL / absent = a staff order (DR-028). */
  guestSessionId?: string | null;
}

/** One saved order line (BRIEF-087 P-6, BRIEF-090 P-6): the id from save(), for the stock deduction in the same transaction. */
export interface InsertedLine {
  orderItemId: string;
  variantId: string;
  menuItemId: string;
  quantity: number;
}

export interface InsertedOrder {
  orderId: string;
  lines: InsertedLine[];
}

export interface LockedTicket {
  id: string;
  orderId: string;
  visitId: string;
  status: OrderStatus;
  sentAt: Date | null;
  seatKind: TableSeatKind;
  issueReason: string | null;
  issueItemId: string | null;
  issueNote: string | null;
  issueReportedBy: string | null;
  issueEscalatedAt: Date | null;
}

export interface TicketIssueWrite {
  status: OrderStatus;
  reason: string | null;
  itemId: string | null;
  note: string | null;
  reportedBy: string | null;
  escalatedAt: Date | null;
}

export type TicketLineState = 'active' | 'cancelled' | 'missing';

export interface OrderQuery {
  orderId?: string;
  visitId?: string;
  ticketId?: string;
  statuses?: OrderStatus[];
  excludeCharge: boolean;
  escalatedOnly?: boolean;
}

export interface BillRow {
  visitId: string;
  total: string;
  itemCount: number;
}

export interface OrderTotal {
  orderId: string;
  total: string;
}

export interface PendingItemLine {
  itemId: string;
  quantity: number;
  ticketId: string;
  ticketStatus: OrderStatus;
  visitId: string;
  orderNumber: number;
  seatLabel: string;
}

export interface LockedItemAdjustment {
  itemId: string;
  ticketId: string;
  orderId: string;
  visitId: string;
  visitState: string;
  /** Locked with the line (P-7), so the cancel-or-waste choice holds until commit. */
  ticketStatus: OrderStatus;
  cancelledAt: Date | null;
  cancelKind: 'void' | 'comp' | null;
}

export interface LineAdjustmentWrite {
  itemId: string;
  kind: 'void' | 'comp';
  at: Date;
  cancelledBy: string;
  approvedBy: string | null;
  reason: string;
  note: string | null;
}
