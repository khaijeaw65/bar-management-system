import { OrderSchema, TicketSchema } from '@bar/contracts';
import {
  fetchMockTickets,
  flagMockTicketIssue,
  getFreshMockTickets,
  resetMockTickets,
  resolveMockTicketIssue,
} from '../../mocks/tickets';
import { fetchMockOrder } from '../../mocks/orders';

const byNumber = (n: number) => {
  const t = getFreshMockTickets().items.find((x) => x.orderNumber === n);
  if (!t) throw new Error(`fixture #${n} missing`);
  return t;
};

describe('BRIEF-060 §6 — mock issue flow mirrors the server (AC 10)', () => {
  beforeEach(() => resetMockTickets());

  it('flag → issue in the queue; escalate once → escalatedAt; twice → 409; substitute → accepted', async () => {
    const t = byNumber(44);
    const line = t.items[0];
    if (!line) throw new Error('line');

    const flagged = await flagMockTicketIssue(t.id, { reason: 'out_of_stock', itemId: line.id });
    expect(TicketSchema.parse(flagged).status).toBe('issue');
    expect(flagged.issue).toMatchObject({ reason: 'out_of_stock', itemId: line.id, escalatedAt: null });
    expect(flagged.acceptedBy).toBeNull();
    expect((await fetchMockTickets()).items.find((x) => x.id === t.id)?.status).toBe('issue');

    const escalated = await resolveMockTicketIssue(t.id, { resolution: 'escalate' });
    expect(escalated.status).toBe('issue');
    expect(escalated.issue?.escalatedAt).toEqual(expect.any(String));
    await expect(resolveMockTicketIssue(t.id, { resolution: 'escalate' })).rejects.toMatchObject({
      status: 409,
      message: 'ใบงานนี้ส่งให้ POS แล้ว',
    });

    const resumed = await resolveMockTicketIssue(t.id, { resolution: 'substitute' });
    expect(resumed).toMatchObject({ status: 'accepted', issue: null, acceptedBy: { displayName: 'บีม' } });
  });

  it('rejects a flag from issue (409) and an item that is cancelled (400), like the server', async () => {
    await expect(flagMockTicketIssue(byNumber(48).id, { reason: 'equipment' })).rejects.toMatchObject({ status: 409 });
    const t = byNumber(44);
    const cancelled = t.items.find((l) => l.cancelledAt !== null);
    if (!cancelled) throw new Error('fixture has a cancelled line');
    await expect(flagMockTicketIssue(t.id, { reason: 'out_of_stock', itemId: cancelled.id })).rejects.toMatchObject({
      status: 400,
      message: 'รายการนี้ไม่อยู่ในใบงาน',
    });
    await expect(
      flagMockTicketIssue(t.id, { reason: 'out_of_stock', itemId: 'b0000001-0000-4000-8000-000000000099' }),
    ).rejects.toMatchObject({ status: 400, message: 'รายการนี้ไม่อยู่ในใบงาน' });
  });

  it('resolve on a ticket that is not an issue → 409', async () => {
    await expect(resolveMockTicketIssue(byNumber(44).id, { resolution: 'substitute' })).rejects.toMatchObject({
      status: 409,
    });
  });

  it('GET /orders/:id mock returns every ticket of the order and passes OrderSchema; unknown id → 404', async () => {
    const t = byNumber(42);
    const order = OrderSchema.parse(await fetchMockOrder(t.orderId));
    expect(order.tickets.map((x) => x.id)).toHaveLength(2);
    expect(order.total).toBe('440.00');
    await expect(fetchMockOrder('99999999-9999-4999-8999-999999999999')).rejects.toMatchObject({ status: 404 });
  });
});
