import { handlePushResponse } from '../../../lib/push/tap-routing';
import * as ordersApi from '../../../lib/api/orders';
import type { Order } from '@bar/contracts';

jest.mock('../../../lib/api/orders', () => ({ getOrder: jest.fn() }));

const orderId = '11111111-1111-4111-8111-111111111111';
const sentTicket = '22222222-2222-4222-8222-222222222222';
const openTicket = '33333333-3333-4333-8333-333333333333';
const seatId = '44444444-4444-4444-8444-444444444444';

function response(data: unknown) {
  return { notification: { request: { content: { data } } } } as never;
}
const router = { push: jest.fn(), navigate: jest.fn() };
const getOrder = jest.mocked(ordersApi.getOrder);

beforeEach(() => jest.clearAllMocks());

describe('handlePushResponse (AC-5)', () => {
  it('order → ticket detail of the first ticket that is not sent', async () => {
    getOrder.mockResolvedValue({ id: orderId, tickets: [{ id: sentTicket, status: 'sent' }, { id: openTicket, status: 'pending' }] } as unknown as Order);
    await handlePushResponse(response({ refType: 'order', refId: orderId }), router);
    expect(getOrder).toHaveBeenCalledWith(orderId);
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/ticket/[ticketId]',
      params: { ticketId: openTicket, orderId },
    });
  });

  it('order whose tickets are all sent, or a failed fetch → orders tab', async () => {
    getOrder.mockResolvedValueOnce({ id: orderId, tickets: [{ id: sentTicket, status: 'sent' }] } as unknown as Order);
    await handlePushResponse(response({ refType: 'order', refId: orderId }), router);
    getOrder.mockRejectedValueOnce(new Error('offline'));
    await handlePushResponse(response({ refType: 'order', refId: orderId }), router);
    expect(router.navigate).toHaveBeenCalledTimes(2);
    expect(router.navigate).toHaveBeenCalledWith('/(tabs)/orders');
    expect(router.push).not.toHaveBeenCalled();
  });

  it('table_seat → tables tab carrying the seat id', async () => {
    await handlePushResponse(response({ refType: 'table_seat', refId: seatId }), router);
    expect(router.navigate).toHaveBeenCalledWith({ pathname: '/(tabs)/tables', params: { seatId } });
    expect(getOrder).not.toHaveBeenCalled();
  });

  it('unknown → orders tab', async () => {
    await handlePushResponse(response({ refType: 'nope' }), router);
    expect(router.navigate).toHaveBeenCalledWith('/(tabs)/orders');
  });
});
