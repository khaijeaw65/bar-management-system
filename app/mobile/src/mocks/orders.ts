import type { Order } from '@bar/contracts';
import { ApiError } from '../lib/api/client';
import { mockTicketSnapshot } from './tickets';

const MOCK_DELAY_MS = process.env.NODE_ENV === 'test' ? 0 : 300;

/** Builds the order from the mock ticket store, so it always matches what the queue shows. */
export async function fetchMockOrder(id: string): Promise<Order> {
  if (MOCK_DELAY_MS > 0) {
    await new Promise((resolve) => setTimeout(resolve, MOCK_DELAY_MS));
  }
  const tickets = mockTicketSnapshot().items.filter((t) => t.orderId === id);
  const [first] = tickets;
  if (!first) {
    throw new ApiError(404, 'NOT_FOUND', 'ไม่พบออเดอร์');
  }
  const totalSatang = tickets
    .flatMap((t) => t.items)
    .filter((l) => l.cancelledAt === null && l.comp === null)
    .reduce((sum, l) => sum + Math.round(Number(l.lineTotal) * 100), 0);
  return {
    id,
    visitId: 'd0000001-0000-4000-8000-000000000001',
    orderNumber: first.orderNumber,
    businessDate: first.createdAt.slice(0, 10),
    createdAt: first.createdAt,
    createdBy: null,
    tickets,
    total: (totalSatang / 100).toFixed(2),
  };
}
