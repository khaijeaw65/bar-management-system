import { Injectable } from '@nestjs/common';
import type { TicketReport } from '@bar/contracts';
import { DomainException } from '../../../common/domain-exception.js';
import { ITicketReportQueries } from '../domain/ports/ticket-report.queries.port.js';
import type { ITicketBuyer, ITicketCounts, ITicketReportEvent, ITicketReportParts } from '../domain/tickets.types.js';

/**
 * The owner's ticket report (BRIEF-143 P-5): sold vs checked in, ticket income per price, buyers (phone last 4,
 * PS7) and the hold / slip summary. Read only; a ticketed event of any status — open, private or unknown → 404.
 */
@Injectable()
export class TicketReportService {
  public constructor(private readonly ticketReportQueries: ITicketReportQueries) {}

  public async report(eventId: string): Promise<TicketReport> {
    const event = await this.findTicketedEvent(eventId);
    const counts = await this.ticketReportQueries.ticketCounts(event.id);
    const holds = await this.ticketReportQueries.holdSummary(event.id);
    const revenueByPrice = await this.ticketReportQueries.revenueByPrice(event.id);
    // Each paid hold carries at least one ticket, so `sold` bounds the buyer rows without ever cutting one.
    const buyers = await this.ticketReportQueries.buyers(event.id, counts.sold);
    return this.buildReport(event, counts, { holds, revenueByPrice, buyers });
  }

  private async findTicketedEvent(eventId: string): Promise<ITicketReportEvent> {
    const event = await this.ticketReportQueries.findTicketedEvent(eventId);
    if (!event) throw new DomainException('NOT_FOUND', 'ไม่พบอีเวนต์', 404);
    return event;
  }

  private buildReport(event: ITicketReportEvent, counts: ITicketCounts, parts: ITicketReportParts): TicketReport {
    const { holds } = parts;
    return {
      eventId: event.id,
      capacity: event.capacity,
      sold: counts.sold,
      checkedIn: counts.checkedIn,
      notArrived: counts.sold - counts.checkedIn,
      revenue: holds.revenue,
      revenueByPrice: parts.revenueByPrice.map((group) => ({ unitPrice: group.unitPrice, qty: group.qty })),
      buyers: parts.buyers.map((buyer) => this.toBuyer(buyer)),
      holds: {
        total: holds.total,
        paid: holds.paid,
        paidSeats: holds.paidSeats,
        paidLate: holds.paidLate,
        expiredUnpaid: holds.expiredUnpaid,
        rejectedLate: holds.rejectedLate,
      },
    };
  }

  private toBuyer(buyer: ITicketBuyer): TicketReport['buyers'][number] {
    return {
      buyerName: buyer.buyerName,
      phoneLast4: buyer.phoneLast4,
      qty: buyer.qty,
      paidAt: buyer.paidAt.toISOString(),
      earlyBird: buyer.earlyBird,
      checkedIn: buyer.checkedIn,
    };
  }
}
