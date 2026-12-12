import './set-auth-env.js';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/bootstrap/configure-app.js';
import { Clock } from '../src/common/clock.js';
import { seedVenue } from '../src/cli/seed-venue.js';
import { RedisService } from '../src/providers/redis/redis.service.js';
import { clearStaffAndVenue, insertStaff, staffSession } from './staff-session.js';

// Saturday 17 Oct 2026, 10:00 Bangkok. Friday 16 Oct and Thursday 15 Oct nights have ended.
const NOW = new Date('2026-10-17T10:00:00+07:00');
const UNKNOWN = '00000000-0000-4000-8000-000000000099';

type Body = Record<string, unknown>;

function bkk(local: string): Date {
  return new Date(`${local.replace(' ', 'T')}:00+07:00`);
}

describe('Event night report (e2e, BRIEF-109 AC 12-14)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let ownerToken: string;
  let staffToken: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(Clock)
      .useValue({ now: () => NOW })
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    dataSource = app.get(DataSource);
    await dataSource.runMigrations();
  });

  afterAll(async () => {
    await clearStaffAndVenue(dataSource);
    await app.close();
  });

  beforeEach(async () => {
    await clearStaffAndVenue(dataSource);
    await app.get(RedisService).client.flushdb();
    ownerToken = (await staffSession(app, await insertStaff(dataSource, 'Owner', 'เจ้าของ'))).accessToken;
    staffToken = (await staffSession(app, await insertStaff(dataSource, 'Staff', 'พนักงาน'))).accessToken;
    await seedVenue(dataSource);
  });

  describe('AC 12: revenue against the last 4 normal same weekdays', () => {
    it('skips a Friday with another event and nets out the performer fee', async () => {
      const event = await publishedEvent('2026-10-16 21:00', '2026-10-17 02:00', '1000.00');
      await publishedEvent('2026-09-25 21:00', '2026-09-25 23:00', null);
      // Inside the window: start inclusive, end exclusive.
      await paid('1200.00', '2026-10-16 21:00');
      await paid('1300.00', '2026-10-16 23:30');
      await paid('500.00', '2026-10-17 01:59');
      await paid('999.00', '2026-10-16 20:59');
      await paid('888.00', '2026-10-17 02:00');
      await pendingPayment('777.00');
      // Fridays −1 … −5; −5 is exactly at the moved start (the first sale is not before it).
      await paid('1000.00', '2026-10-09 22:00');
      await paid('1500.00', '2026-10-02 22:00');
      await paid('5000.00', '2026-09-25 22:00');
      await paid('2000.00', '2026-09-18 22:00');
      await paid('1201.00', '2026-09-11 21:00');

      const report = await reportOf(event.id).expect(200);
      expect(report.body.data).toEqual({
        eventId: event.id,
        startsAt: event.startsAt,
        endsAt: event.endsAt,
        revenue: '3000.00',
        performerFee: '1000.00',
        baseline: {
          average: '1425.25',
          weeksUsed: 4,
          weeks: [
            { date: '2026-10-09', revenue: '1000.00', skipped: null },
            { date: '2026-10-02', revenue: '1500.00', skipped: null },
            { date: '2026-09-25', revenue: null, skipped: 'event' },
            { date: '2026-09-18', revenue: '2000.00', skipped: null },
            { date: '2026-09-11', revenue: '1201.00', skipped: null },
          ],
        },
        vsBaseline: '1574.75',
        vsBaselinePercent: '110.5',
        netAfterPerformer: '574.75',
        openBills: 0,
        final: true,
      });
    });

    it('reports a night below the baseline with negative figures, rounding the percent away from zero', async () => {
      const event = await publishedEvent('2026-10-15 19:00', '2026-10-15 23:00', '500.00');
      await paid('19170.00', '2026-10-15 20:00');
      await paid('20000.00', '2026-10-08 20:00');
      await paid('20000.00', '2026-10-01 20:00');
      await paid('20000.00', '2026-09-24 20:00');
      await paid('20000.00', '2026-09-17 20:00');
      await paid('50.00', '2026-09-10 12:00');

      const report = await reportOf(event.id).expect(200);
      expect(report.body.data).toMatchObject({
        revenue: '19170.00',
        performerFee: '500.00',
        baseline: { average: '20000.00', weeksUsed: 4 },
        vsBaseline: '-830.00',
        vsBaselinePercent: '-4.2',
        netAfterPerformer: '-1330.00',
      });
    });
  });

  describe('AC 13: short history and open bills', () => {
    it('uses only the weeks after the first sale', async () => {
      const event = await publishedEvent('2026-10-16 21:00', '2026-10-17 02:00', null);
      await paid('2000.00', '2026-10-16 22:00');
      await paid('1000.00', '2026-10-09 22:00');
      await paid('1500.00', '2026-10-02 22:00');
      await paid('10.00', '2026-09-28 12:00');

      const report = await reportOf(event.id).expect(200);
      const baseline = report.body.data.baseline;
      expect(baseline.weeksUsed).toBe(2);
      expect(baseline.average).toBe('1250.00');
      expect(baseline.weeks.slice(0, 2)).toEqual([
        { date: '2026-10-09', revenue: '1000.00', skipped: null },
        { date: '2026-10-02', revenue: '1500.00', skipped: null },
      ]);
      expect(baseline.weeks).toHaveLength(8);
      for (const week of baseline.weeks.slice(2)) {
        expect(week).toMatchObject({ revenue: null, skipped: 'before_first_sale' });
      }
      expect(report.body.data).toMatchObject({ performerFee: '0.00', vsBaseline: '750.00', vsBaselinePercent: '60.0' });
    });

    it('has no baseline when nothing was ever sold', async () => {
      const event = await publishedEvent('2026-10-16 21:00', '2026-10-17 02:00', '1000.00');
      const report = await reportOf(event.id).expect(200);
      expect(report.body.data).toMatchObject({
        revenue: '0.00',
        baseline: { average: null, weeksUsed: 0 },
        vsBaseline: null,
        vsBaselinePercent: null,
        netAfterPerformer: null,
      });
      expect(report.body.data.baseline.weeks).toHaveLength(8);
    });

    it('counts only live visits opened near the window as open bills', async () => {
      const event = await publishedEvent('2026-10-16 21:00', '2026-10-17 02:00', null);
      await visit('T1', 'abandoned', bkk('2026-10-16 22:00'));
      await visit('T2', 'open', bkk('2026-10-13 22:00'));
      const settled = await reportOf(event.id).expect(200);
      expect(settled.body.data).toMatchObject({ openBills: 0, final: true });

      await visit('T3', 'active', bkk('2026-10-16 23:00'));
      const open = await reportOf(event.id).expect(200);
      expect(open.body.data).toMatchObject({ openBills: 1, final: false });
    });
  });

  describe('AC 14: when there is no report', () => {
    it('refuses draft, cancelled and not-started events, an unknown id and Staff', async () => {
      const draft = await createEvent('2026-10-16 21:00', '2026-10-17 02:00', null);
      await expectUnavailable(draft.id, 'draft');

      const cancelled = await publishedEvent('2026-10-09 21:00', '2026-10-10 02:00', null);
      await dataSource.query(`UPDATE event SET status = 'cancelled' WHERE id = $1`, [cancelled.id]);
      await expectUnavailable(cancelled.id, 'cancelled');

      const later = await publishedEvent('2026-10-18 21:00', '2026-10-19 02:00', null);
      await expectUnavailable(later.id, 'not_started');

      const unknown = await reportOf(UNKNOWN);
      expect(unknown.status).toBe(404);
      expect(unknown.body.code).toBe('NOT_FOUND');

      const staff = await request(app.getHttpServer())
        .get(`/api/events/${later.id}/report`)
        .set({ Authorization: `Bearer ${staffToken}` });
      expect(staff.status).toBe(403);
    });
  });

  async function expectUnavailable(eventId: string, reason: string): Promise<void> {
    const response = await reportOf(eventId);
    expect(response.status).toBe(409);
    expect(response.body.code).toBe('EVENT_REPORT_UNAVAILABLE');
    expect(response.body.data).toMatchObject({ reason });
  }

  async function publishedEvent(
    start: string,
    end: string,
    performerFee: string | null,
  ): Promise<{ id: string; startsAt: string; endsAt: string }> {
    const event = await createEvent(start, end, performerFee);
    await owner('post', `/events/${event.id}/publish`).expect(200);
    return event;
  }

  async function createEvent(
    start: string,
    end: string,
    performerFee: string | null,
  ): Promise<{ id: string; startsAt: string; endsAt: string }> {
    const body: Body = {
      kind: 'open',
      categoryId: null,
      title: `Night ${start}`,
      posterKey: null,
      description: null,
      startsAt: bkk(start).toISOString(),
      endsAt: bkk(end).toISOString(),
      performer: null,
      performerFee,
    };
    const response = await owner('post', '/events').send(body).expect(201);
    return {
      id: response.body.data.id as string,
      startsAt: response.body.data.startsAt as string,
      endsAt: response.body.data.endsAt as string,
    };
  }

  async function visit(label: string, state: string, openedAt: Date): Promise<string> {
    const [row] = await dataSource.query(
      `INSERT INTO visit (table_seat_id, state, opened_at)
       SELECT id, $2::visit_state, $3 FROM table_seat WHERE label = $1 RETURNING id`,
      [label, state, openedAt],
    );
    return row.id;
  }

  async function closedVisit(paidAt: Date): Promise<string> {
    const [row] = await dataSource.query(
      `INSERT INTO visit (table_seat_id, state, opened_at, closed_at)
       SELECT id, 'closed'::visit_state, $1, $1 FROM table_seat WHERE label = 'C1' RETURNING id`,
      [paidAt],
    );
    return row.id;
  }

  async function paid(amount: string, at: string): Promise<void> {
    const paidAt = bkk(at);
    await dataSource.query(
      `INSERT INTO payment (visit_id, amount, method, status, confirmed_via, paid_at, attempt_id)
       VALUES ($1, $2, 'cash', 'completed', 'cash', $3, uuid_generate_v4())`,
      [await closedVisit(paidAt), amount, paidAt],
    );
  }

  async function pendingPayment(amount: string): Promise<void> {
    await dataSource.query(
      `INSERT INTO payment (visit_id, amount, method, status, attempt_id)
       VALUES ($1, $2, 'promptpay', 'pending', uuid_generate_v4())`,
      [await closedVisit(bkk('2026-10-16 22:00')), amount],
    );
  }

  function reportOf(eventId: string): request.Test {
    return owner('get', `/events/${eventId}/report`);
  }

  function owner(method: 'get' | 'post', path: string): request.Test {
    return request(app.getHttpServer())[method](`/api${path}`).set({ Authorization: `Bearer ${ownerToken}` });
  }
});
