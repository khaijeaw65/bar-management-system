import { Injectable } from '@nestjs/common';
import type { EventReport, EventReportWeek } from '@bar/contracts';
import { businessDate } from '../../../common/business-date.js';
import { Clock } from '../../../common/clock.js';
import { DomainException } from '../../../common/domain-exception.js';
import {
  IEventReportQueries,
  type IBaselineCandidate,
  type IReportEvent,
} from '../domain/ports/event-report.queries.port.js';
import { averageMoney, percentAgainst, subtractMoney } from './event-report-math.js';
import type { IEventReportParts } from './event-report.types.js';

const WEEKS_NEEDED = 4;
// Midnight cut-off: a moved start keeps its Bangkok calendar date (an event at 00:30 gets that day).
const CALENDAR_CUTOFF = '00:00';

/**
 * Event night report E⑧ (BRIEF-109 P-7): takings in the event window against the mean of the last 4 normal
 * same weekdays (no other published event, after the first sale), minus the performer fee. Read only.
 */
@Injectable()
export class EventReportService {
  public constructor(
    private readonly eventReportQueries: IEventReportQueries,
    private readonly clock: Clock,
  ) {}

  public async report(eventId: string): Promise<EventReport> {
    const event = await this.findReportableEvent(eventId);
    const revenue = await this.eventReportQueries.revenue(event);
    const weeks = this.usedWeeks(await this.eventReportQueries.baselineCandidates(event));
    const openBills = await this.eventReportQueries.openBills(event);
    return this.buildReport({ event, revenue, weeks, openBills });
  }

  private async findReportableEvent(eventId: string): Promise<IReportEvent> {
    const event = await this.eventReportQueries.findEvent(eventId);
    if (!event) throw new DomainException('NOT_FOUND', 'ไม่พบอีเวนต์', 404);
    if (event.status !== 'published') throw this.unavailable(event.status);
    if (event.startsAt.getTime() > this.clock.now().getTime()) throw this.unavailable('not_started');
    return event;
  }

  private unavailable(reason: 'draft' | 'cancelled' | 'not_started'): DomainException {
    return new DomainException('EVENT_REPORT_UNAVAILABLE', 'ยังดูรายงานอีเวนต์นี้ไม่ได้', 409, { reason });
  }

  /** Newest first; stops at the 4th usable week, so the list ends there. */
  private usedWeeks(candidates: readonly IBaselineCandidate[]): EventReportWeek[] {
    const weeks: EventReportWeek[] = [];
    for (const candidate of candidates) {
      if (this.countUsed(weeks) === WEEKS_NEEDED) break;
      weeks.push(this.toWeek(candidate));
    }
    return weeks;
  }

  private toWeek(candidate: IBaselineCandidate): EventReportWeek {
    const date = businessDate(candidate.movedStart, CALENDAR_CUTOFF);
    if (candidate.hasEvent) return { date, revenue: null, skipped: 'event' };
    if (candidate.beforeFirstSale) return { date, revenue: null, skipped: 'before_first_sale' };
    return { date, revenue: candidate.revenue, skipped: null };
  }

  private countUsed(weeks: readonly EventReportWeek[]): number {
    return weeks.filter((week) => week.skipped === null).length;
  }

  private buildReport(input: IEventReportParts): EventReport {
    const used = input.weeks.flatMap((week) => (week.revenue === null ? [] : [week.revenue]));
    const average = averageMoney(used);
    const performerFee = input.event.performerFee ?? '0.00';
    const vsBaseline = average === null ? null : subtractMoney(input.revenue, average);
    return {
      eventId: input.event.id,
      startsAt: input.event.startsAt.toISOString(),
      endsAt: input.event.endsAt.toISOString(),
      revenue: input.revenue,
      performerFee,
      baseline: { average, weeksUsed: used.length, weeks: input.weeks },
      vsBaseline,
      vsBaselinePercent: average === null || vsBaseline === null ? null : percentAgainst(vsBaseline, average),
      netAfterPerformer: average === null ? null : subtractMoney(input.revenue, average, performerFee),
      openBills: input.openBills,
      final: this.clock.now().getTime() >= input.event.endsAt.getTime() && input.openBills === 0,
    };
  }
}
