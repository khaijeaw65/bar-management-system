import type { Clock } from '../../../common/clock.js';
import type { IEventWindow } from '../domain/events.types.js';
import type {
  IBaselineCandidate,
  IEventReportQueries,
  IReportEvent,
} from '../domain/ports/event-report.queries.port.js';
import { EventReportService } from './event-report.service.js';

const START = new Date('2026-10-16T14:00:00.000Z');
const END = new Date('2026-10-16T19:00:00.000Z');
const AFTER = new Date('2026-10-17T03:00:00.000Z');

describe('EventReportService (BRIEF-109 P-7)', () => {
  it('stops at the 4th usable week and keeps the skipped rows before it', async () => {
    const queries = new FakeQueries(event(), [
      week(1, '1000.00'),
      { ...week(2, '9.00'), hasEvent: true },
      week(3, '2000.00'),
      week(4, '3000.00'),
      week(5, '4000.00'),
      week(6, '5000.00'),
    ]);
    const report = await service(queries, AFTER).report('event-1');
    expect(report.baseline.weeks.map((row) => row.skipped)).toEqual([null, 'event', null, null, null]);
    expect(report.baseline).toMatchObject({ weeksUsed: 4, average: '2500.00' });
    expect(report.baseline.weeks[0]).toEqual({ date: '2026-10-09', revenue: '1000.00', skipped: null });
  });

  it('marks weeks before the first sale and has no baseline when none is usable', async () => {
    const queries = new FakeQueries(event({ performerFee: null }), [
      { ...week(1, '0.00'), beforeFirstSale: true },
      { ...week(2, '0.00'), beforeFirstSale: true },
    ]);
    const report = await service(queries, AFTER).report('event-1');
    expect(report).toMatchObject({
      performerFee: '0.00',
      baseline: { average: null, weeksUsed: 0 },
      vsBaseline: null,
      vsBaselinePercent: null,
      netAfterPerformer: null,
    });
    expect(report.baseline.weeks.every((row) => row.skipped === 'before_first_sale')).toBe(true);
  });

  it('is final only after the end with no open bills; a running event reports', async () => {
    expect((await service(new FakeQueries(event(), [], 0), AFTER).report('event-1')).final).toBe(true);
    expect((await service(new FakeQueries(event(), [], 1), AFTER).report('event-1')).final).toBe(false);
    const running = new Date('2026-10-16T16:00:00.000Z');
    expect((await service(new FakeQueries(event(), [], 0), running).report('event-1')).final).toBe(false);
  });

  it('refuses unknown, draft, cancelled and not-started events', async () => {
    await expect(service(new FakeQueries(null, []), AFTER).report('x')).rejects.toMatchObject({ code: 'NOT_FOUND' });
    for (const status of ['draft', 'cancelled'] as const) {
      await expect(service(new FakeQueries(event({ status }), []), AFTER).report('event-1')).rejects.toMatchObject({
        code: 'EVENT_REPORT_UNAVAILABLE',
        errorData: { reason: status },
      });
    }
    const early = new Date('2026-10-16T13:59:59.000Z');
    await expect(service(new FakeQueries(event(), []), early).report('event-1')).rejects.toMatchObject({
      errorData: { reason: 'not_started' },
    });
  });
});

function service(queries: IEventReportQueries, now: Date): EventReportService {
  const clock: Clock = { now: () => now };
  return new EventReportService(queries, clock);
}

function event(extra: Partial<IReportEvent> = {}): IReportEvent {
  return { id: 'event-1', status: 'published', startsAt: START, endsAt: END, performerFee: '1000.00', ...extra };
}

function week(weeksBack: number, revenue: string): IBaselineCandidate {
  const movedStart = new Date(START.getTime() - weeksBack * 7 * 24 * 3600 * 1000);
  return { weeksBack, movedStart, hasEvent: false, beforeFirstSale: false, revenue };
}

class FakeQueries implements IEventReportQueries {
  public constructor(
    private readonly row: IReportEvent | null,
    private readonly candidates: IBaselineCandidate[],
    private readonly open = 0,
  ) {}

  public async findEvent(): Promise<IReportEvent | null> {
    return this.row;
  }

  public async revenue(_window: IEventWindow): Promise<string> {
    return '3000.00';
  }

  public async baselineCandidates(): Promise<IBaselineCandidate[]> {
    return this.candidates;
  }

  public async openBills(): Promise<number> {
    return this.open;
  }
}
