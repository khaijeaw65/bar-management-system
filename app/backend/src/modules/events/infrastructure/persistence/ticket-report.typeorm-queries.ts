import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import { money } from '../../../../common/money.js';
import { readDate, readOptionalInt, readOptionalText, readText } from '../../../../common/persistence/row-values.js';
import { ITicketReportQueries } from '../../domain/ports/ticket-report.queries.port.js';
import type {
  ITicketBuyer,
  ITicketCounts,
  ITicketHoldSummary,
  ITicketPriceGroup,
  ITicketReportEvent,
} from '../../domain/tickets.types.js';

const TICKETED_EVENT_SQL = `SELECT id, capacity FROM event WHERE id = $1 AND kind = 'ticketed'`;

const TICKET_COUNTS_SQL = `
  SELECT count(*)::int AS sold, count(checked_in_at)::int AS checked_in FROM ticket WHERE event_id = $1`;

// P-5: a hold is only `rejected` by a late slip on a full event (BRIEF-142 P-3.4), so all of them count as late.
const HOLD_SUMMARY_SQL = `
  SELECT COALESCE(sum(amount) FILTER (WHERE status = 'paid'), 0)::text AS revenue,
         count(*)::int AS total,
         count(*) FILTER (WHERE status = 'paid')::int AS paid,
         COALESCE(sum(qty) FILTER (WHERE status = 'paid'), 0)::int AS paid_seats,
         count(*) FILTER (WHERE status = 'paid' AND paid_at > expires_at)::int AS paid_late,
         count(*) FILTER (WHERE status = 'held' AND expires_at <= now())::int AS expired_unpaid,
         count(*) FILTER (WHERE status = 'rejected')::int AS rejected_late
    FROM ticket_hold WHERE event_id = $1`;

const REVENUE_BY_PRICE_SQL = `
  SELECT unit_price::text AS unit_price, sum(qty)::int AS qty
    FROM ticket_hold WHERE event_id = $1 AND status = 'paid'
   GROUP BY unit_price ORDER BY unit_price`;

// PS7: only the last 4 digits ever leave the database; a purged phone stays NULL.
const BUYERS_SQL = `
  SELECT h.buyer_name, right(regexp_replace(h.buyer_phone, '\\D', '', 'g'), 4) AS phone_last4, h.qty, h.paid_at,
         COALESCE(h.consent_at < e.early_bird_until, false) AS early_bird,
         (SELECT count(*)::int FROM ticket t WHERE t.hold_id = h.id AND t.checked_in_at IS NOT NULL) AS checked_in
    FROM ticket_hold h
    JOIN event e ON e.id = h.event_id
   WHERE h.event_id = $1 AND h.status = 'paid'
   ORDER BY h.paid_at DESC, h.id
   LIMIT $2`;

/** The owner's ticket report (BRIEF-143 P-5) by raw SQL, as `event-report.typeorm-queries.ts`. */
@Injectable()
export class TicketReportTypeormQueries implements ITicketReportQueries {
  public constructor(private readonly txHost: TransactionHost<TransactionalAdapterTypeOrm>) {}

  public async findTicketedEvent(id: string): Promise<ITicketReportEvent | null> {
    const rows: Array<Record<string, unknown>> = await this.txHost.tx.query(TICKETED_EVENT_SQL, [id]);
    const row = rows[0];
    if (!row) return null;
    return { id: readText(row.id), capacity: readOptionalInt(row.capacity) };
  }

  public async ticketCounts(eventId: string): Promise<ITicketCounts> {
    const rows: Array<Record<string, unknown>> = await this.txHost.tx.query(TICKET_COUNTS_SQL, [eventId]);
    return { sold: this.readInt(rows[0]?.sold), checkedIn: this.readInt(rows[0]?.checked_in) };
  }

  public async holdSummary(eventId: string): Promise<ITicketHoldSummary> {
    const rows: Array<Record<string, unknown>> = await this.txHost.tx.query(HOLD_SUMMARY_SQL, [eventId]);
    const row = rows[0];
    if (!row) throw new Error('the hold summary returned no row');
    return {
      revenue: money(readText(row.revenue)),
      total: this.readInt(row.total),
      paid: this.readInt(row.paid),
      paidSeats: this.readInt(row.paid_seats),
      paidLate: this.readInt(row.paid_late),
      expiredUnpaid: this.readInt(row.expired_unpaid),
      rejectedLate: this.readInt(row.rejected_late),
    };
  }

  public async revenueByPrice(eventId: string): Promise<ITicketPriceGroup[]> {
    const rows: Array<Record<string, unknown>> = await this.txHost.tx.query(REVENUE_BY_PRICE_SQL, [eventId]);
    return rows.map((row) => ({ unitPrice: money(readText(row.unit_price)), qty: this.readInt(row.qty) }));
  }

  public async buyers(eventId: string, limit: number): Promise<ITicketBuyer[]> {
    const rows: Array<Record<string, unknown>> = await this.txHost.tx.query(BUYERS_SQL, [eventId, limit]);
    return rows.map((row) => this.toBuyer(row));
  }

  private toBuyer(row: Record<string, unknown>): ITicketBuyer {
    return {
      buyerName: readText(row.buyer_name),
      phoneLast4: readOptionalText(row.phone_last4),
      qty: this.readInt(row.qty),
      paidAt: readDate(row.paid_at),
      earlyBird: row.early_bird === true,
      checkedIn: this.readInt(row.checked_in),
    };
  }

  private readInt(value: unknown): number {
    const parsed = readOptionalInt(value);
    if (parsed === null) throw new Error('row is missing an integer');
    return parsed;
  }
}
