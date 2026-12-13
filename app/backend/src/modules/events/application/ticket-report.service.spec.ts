import { assert } from 'vitest';
import { DomainException } from '../../../common/domain-exception.js';
import type { ITicketReportQueries } from '../domain/ports/ticket-report.queries.port.js';
import type { ITicketBuyer, ITicketHoldSummary, ITicketReportEvent } from '../domain/tickets.types.js';
import { TicketReportService } from './ticket-report.service.js';

const PAID_AT = new Date('2027-01-15T13:14:00.000Z');
const SUMMARY: ITicketHoldSummary = {
  revenue: '22500.00',
  total: 43,
  paid: 32,
  paidSeats: 80,
  paidLate: 2,
  expiredUnpaid: 10,
  rejectedLate: 1,
};
const BUYER: ITicketBuyer = { buyerName: 'คุณบี', phoneLast4: null, qty: 2, paidAt: PAID_AT, earlyBird: true, checkedIn: 1 };

function harness(event: ITicketReportEvent | null): { service: TicketReportService; buyerLimits: number[] } {
  const buyerLimits: number[] = [];
  const queries: ITicketReportQueries = {
    findTicketedEvent: async () => event,
    ticketCounts: async () => ({ sold: 80, checkedIn: 73 }),
    holdSummary: async () => SUMMARY,
    revenueByPrice: async () => [
      { unitPrice: '250.00', qty: 30 },
      { unitPrice: '300.00', qty: 50 },
    ],
    buyers: async (_eventId, limit) => {
      buyerLimits.push(limit);
      return [BUYER];
    },
  };
  return { service: new TicketReportService(queries), buyerLimits };
}

describe('TicketReportService', () => {
  it('builds the report: not arrived = sold − checked in, money as strings, paid times as ISO', async () => {
    const report = harness({ id: 'e2', capacity: 80 });

    const result = await report.service.report('e2');

    expect(result).toEqual({
      eventId: 'e2',
      capacity: 80,
      sold: 80,
      checkedIn: 73,
      notArrived: 7,
      revenue: '22500.00',
      revenueByPrice: [
        { unitPrice: '250.00', qty: 30 },
        { unitPrice: '300.00', qty: 50 },
      ],
      buyers: [{ buyerName: 'คุณบี', phoneLast4: null, qty: 2, paidAt: PAID_AT.toISOString(), earlyBird: true, checkedIn: 1 }],
      holds: { total: 43, paid: 32, paidSeats: 80, paidLate: 2, expiredUnpaid: 10, rejectedLate: 1 },
    });
  });

  it('bounds the buyer rows by the tickets sold', async () => {
    const report = harness({ id: 'e2', capacity: 80 });

    await report.service.report('e2');

    expect(report.buyerLimits).toEqual([80]);
  });

  it('answers 404 NOT_FOUND for an unknown or non-ticketed event', async () => {
    const report = harness(null);

    const error = await report.service.report('e9').catch((caught: unknown) => caught);

    assert(error instanceof DomainException, 'a DomainException');
    expect(error.code).toBe('NOT_FOUND');
    expect(error.getStatus()).toBe(404);
  });
});
