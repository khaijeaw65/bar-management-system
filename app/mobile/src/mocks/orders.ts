import { OrderSchema, type Order, type PlaceOrderRequest } from '@bar/contracts';
import { ApiError } from '../lib/api/client';
import { fromSatang, toSatang } from '../lib/order/money';
import { mockMenuItems } from './menu';
import { getFreshMockTables } from './tables';
import { getFreshMockTickets, mockTicketSnapshot } from './tickets';

/** Dev-only switch for the send failures (brief AC-8). Also settable at start with EXPO_PUBLIC_MOCK_PLACE_ORDER_ERROR. */
export type MockPlaceOrderError = 'network' | 'sold_out' | 'out_of_window' | 'closed' | 'forbidden' | 'validation';

const ERRORS: readonly MockPlaceOrderError[] = ['network', 'sold_out', 'out_of_window', 'closed', 'forbidden', 'validation'];

function initialError(): MockPlaceOrderError | null {
  const value = process.env.EXPO_PUBLIC_MOCK_PLACE_ORDER_ERROR;
  return ERRORS.find((entry) => entry === value) ?? null;
}

let mockError: MockPlaceOrderError | null = initialError();
let mockDelayMs = process.env.NODE_ENV === 'test' ? 0 : 300;
let nextOrderNumber = 45;
/** Idempotency-Key → order: a replay returns the same order, like the server. */
const placed = new Map<string, Order>();

export function setMockPlaceOrderError(error: MockPlaceOrderError | null): void {
  mockError = error;
}

export function setMockPlaceOrderDelayMs(ms: number): void {
  mockDelayMs = ms;
}

export function resetMockOrders(): void {
  mockError = initialError();
  nextOrderNumber = 45;
  placed.clear();
}

function failure(error: MockPlaceOrderError, body: PlaceOrderRequest): ApiError {
  const variantId = body.items[0]?.variantId ?? '';
  switch (error) {
    case 'network':
      return new ApiError(0, 'NETWORK_ERROR', 'timeout of 15000ms exceeded');
    case 'sold_out':
    case 'out_of_window':
      return new ApiError(409, 'ITEM_UNAVAILABLE', 'รายการนี้หมดหรือยังไม่เปิดขาย', {
        details: [{ variantId, reason: error }],
      });
    case 'closed':
      return new ApiError(409, 'INVALID_STATE_TRANSITION', 'สถานะโต๊ะไม่ถูกต้อง');
    case 'forbidden':
      return new ApiError(403, 'FORBIDDEN', 'ไม่มีสิทธิ์');
    case 'validation':
      return new ApiError(400, 'VALIDATION_ERROR', 'ไม่พบรายการในเมนู');
  }
}

function priceOf(variantId: string): number {
  const variant = mockMenuItems.items.flatMap((item) => item.variants).find((entry) => entry.id === variantId);
  if (!variant) throw new ApiError(400, 'VALIDATION_ERROR', 'ไม่พบรายการในเมนู');
  return toSatang(variant.price);
}

function buildOrder(visitId: string, body: PlaceOrderRequest): Order {
  const template = getFreshMockTickets().items[0];
  if (!template) throw new Error('ticket fixture missing');
  const seatLabel = getFreshMockTables().items.find((seat) => seat.currentVisit?.id === visitId)?.label ?? 'T3';
  const total = body.items.reduce((sum, line) => sum + priceOf(line.variantId) * line.quantity, 0);
  const orderNumber = nextOrderNumber;
  nextOrderNumber += 1;
  return OrderSchema.parse({
    id: template.orderId,
    visitId,
    orderNumber,
    businessDate: new Date().toISOString().slice(0, 10),
    createdAt: new Date().toISOString(),
    createdBy: null,
    tickets: [{ ...template, orderNumber, seat: { ...template.seat, label: seatLabel } }],
    total: fromSatang(total),
  });
}

export async function placeMockOrder(visitId: string, body: PlaceOrderRequest, key: string): Promise<Order> {
  if (mockDelayMs > 0) await new Promise((resolve) => setTimeout(resolve, mockDelayMs));
  if (mockError) throw failure(mockError, body);
  const replay = placed.get(key);
  if (replay) return replay;
  const order = buildOrder(visitId, body);
  placed.set(key, order);
  return order;
}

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
