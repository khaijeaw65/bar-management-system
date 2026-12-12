import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import { EventStatusSchema } from '@bar/contracts';
import { money } from '../../../../common/money.js';
import { readDate, readOptionalText, readText } from '../../../../common/persistence/row-values.js';
import type { IEventWindow } from '../../domain/events.types.js';
import {
  IEventReportQueries,
  type IBaselineCandidate,
  type IReportEvent,
} from '../../domain/ports/event-report.queries.port.js';

const EVENT_SQL = `
  SELECT id, status, starts_at, ends_at, performer_fee::text AS performer_fee
    FROM event WHERE id = $1`;

// Same revenue as reports.sql.ts PERIOD_TOTALS_SQL: completed payments by paid_at, half-open window.
const REVENUE_SQL = `
  SELECT COALESCE(SUM(amount), 0)::text AS revenue
    FROM payment
   WHERE status = 'completed' AND paid_at >= $1 AND paid_at < $2`;

// 8 candidates in one statement; the service stops after the 4th usable week (P-7).
const BASELINE_SQL = `
  WITH first_sale AS (
    SELECT MIN(paid_at) AS at FROM payment WHERE status = 'completed'
  ),
  weeks AS (
    SELECT k,
           $1::timestamptz - (7 * k) * interval '1 day' AS moved_start,
           $2::timestamptz - (7 * k) * interval '1 day' AS moved_end
      FROM generate_series(1, 8) AS k
  )
  SELECT w.k AS weeks_back,
         w.moved_start,
         EXISTS (
           SELECT 1 FROM event e
            WHERE e.id <> $3 AND e.status = 'published'
              AND e.starts_at < w.moved_end AND e.ends_at > w.moved_start
         ) AS has_event,
         (fs.at IS NULL OR w.moved_start < fs.at) AS before_first_sale,
         (SELECT COALESCE(SUM(p.amount), 0)::text
            FROM payment p
           WHERE p.status = 'completed' AND p.paid_at >= w.moved_start AND p.paid_at < w.moved_end) AS revenue
    FROM weeks w CROSS JOIN first_sale fs
   ORDER BY w.k`;

const OPEN_BILLS_SQL = `
  SELECT count(*)::int AS open_bills
    FROM visit
   WHERE state IN ('open', 'active', 'idle')
     AND opened_at >= $1::timestamptz - interval '12 hours' AND opened_at < $2`;

@Injectable()
export class EventReportTypeormQueries implements IEventReportQueries {
  public constructor(private readonly txHost: TransactionHost<TransactionalAdapterTypeOrm>) {}

  public async findEvent(id: string): Promise<IReportEvent | null> {
    const rows: Array<Record<string, unknown>> = await this.txHost.tx.query(EVENT_SQL, [id]);
    return rows[0] ? this.toEvent(rows[0]) : null;
  }

  public async revenue(window: IEventWindow): Promise<string> {
    const rows: Array<Record<string, unknown>> = await this.txHost.tx.query(REVENUE_SQL, [
      window.startsAt,
      window.endsAt,
    ]);
    return money(readText(rows[0]?.revenue));
  }

  public async baselineCandidates(event: IReportEvent): Promise<IBaselineCandidate[]> {
    const rows: Array<Record<string, unknown>> = await this.txHost.tx.query(BASELINE_SQL, [
      event.startsAt,
      event.endsAt,
      event.id,
    ]);
    return rows.map((row) => this.toCandidate(row));
  }

  public async openBills(window: IEventWindow): Promise<number> {
    const rows: Array<Record<string, unknown>> = await this.txHost.tx.query(OPEN_BILLS_SQL, [
      window.startsAt,
      window.endsAt,
    ]);
    return Number(rows[0]?.open_bills);
  }

  private toEvent(raw: Record<string, unknown>): IReportEvent {
    const fee = readOptionalText(raw.performer_fee);
    return {
      id: readText(raw.id),
      status: EventStatusSchema.parse(raw.status),
      startsAt: readDate(raw.starts_at),
      endsAt: readDate(raw.ends_at),
      performerFee: fee === null ? null : money(fee),
    };
  }

  private toCandidate(raw: Record<string, unknown>): IBaselineCandidate {
    return {
      weeksBack: Number(raw.weeks_back),
      movedStart: readDate(raw.moved_start),
      hasEvent: raw.has_event === true,
      beforeFirstSale: raw.before_first_sale === true,
      revenue: money(readText(raw.revenue)),
    };
  }
}
