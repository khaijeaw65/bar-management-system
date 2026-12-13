import './set-auth-env.js';
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/bootstrap/configure-app.js';
import { Clock } from '../src/common/clock.js';
import { seedMenu } from '../src/cli/seed-menu-catalog.js';
import { seedVenue } from '../src/cli/seed-venue.js';
import { ITurnstileVerifier } from '../src/modules/events/domain/ports/turnstile-verifier.port.js';
import { RedisService } from '../src/providers/redis/redis.service.js';
import { clearStaffAndVenue, insertStaff, staffSession } from './staff-session.js';

// BRIEF-117 — shift open → check → close → review (shift-cash-close S①), AC 1–15.

const TURNSTILE_TOKEN = 'XXXX.DUMMY.TOKEN.XXXX';
const REQUEST_ROUTE = '/api/public/reservation-requests';
const MINUTE_MS = 60 * 1000;

type Method = 'get' | 'post' | 'delete';
type Body = Record<string, unknown>;
type DepositMethod = 'cash' | 'promptpay';

interface PaymentFixture {
  visitId: string;
  amount: string;
  method: 'cash' | 'promptpay';
  via: 'cash' | 'manual' | 'slip_verify' | 'webhook' | null;
  paidAt: Date | null;
  status?: 'pending' | 'completed' | 'cancelled' | 'refunded';
  createdAt?: Date;
  updatedBy?: string | null;
  reason?: string | null;
}

interface Arrived {
  reservationId: string;
  visitId: string;
  depositId: string;
}

function bkk(local: string): Date {
  return new Date(`${local.replace(' ', 'T')}:00+07:00`);
}

function iso(local: string): string {
  return bkk(local).toISOString();
}

/** Settable Clock: every service reads `now` from here, so windows and stamps are exact. */
class TestClock extends Clock {
  private current = bkk('2026-12-09 18:00');

  public now(): Date {
    return new Date(this.current.getTime());
  }

  public set(local: string): void {
    this.current = bkk(local);
  }

  public advance(minutes: number): void {
    this.current = new Date(this.current.getTime() + minutes * MINUTE_MS);
  }
}

class PassingTurnstileVerifier implements ITurnstileVerifier {
  public async verify(): Promise<boolean> {
    return true;
  }
}

describe('Shifts (e2e, BRIEF-117)', () => {
  const clock = new TestClock();
  let app: INestApplication;
  let dataSource: DataSource;
  let ownerToken: string;
  let managerId: string;
  let managerToken: string;
  let cashierToken: string;
  let tonId: string;
  let requestCounter = 0;
  let dayCounter = 0;

  // AC 1–10 timeline
  let shiftA: string;
  const pay = { early: '', slip18: '', slip19: '', manual20: '', manual23: '' };
  const visits = { c1: '', c2: '', c3: '', c4: '', c5: '' };
  let closedA: Record<string, unknown>;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(Clock)
      .useValue(clock)
      .overrideProvider(ITurnstileVerifier)
      .useValue(new PassingTurnstileVerifier())
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    await app.listen(0, '127.0.0.1');
    dataSource = app.get(DataSource);
    await app.get(RedisService).client.flushdb();
    await clearStaffAndVenue(dataSource);
    ownerToken = (await staffSession(app, await insertStaff(dataSource, 'เจ้าของร้าน', 'เจ้าของ'))).accessToken;
    managerId = await insertStaff(dataSource, 'บีม', 'ผู้จัดการ');
    managerToken = (await staffSession(app, managerId)).accessToken;
    cashierToken = (await staffSession(app, await insertStaff(dataSource, 'แคชเชียร์', 'พนักงาน'))).accessToken;
    tonId = await insertStaff(dataSource, 'ต้น', 'พนักงาน');
    await seedVenue(dataSource);
    await seedMenu(dataSource);
    await dataSource.query(`UPDATE venue SET promptpay_id = '0812345678', promptpay_id_type = 'mobile'`);
  });

  afterAll(async () => {
    await clearStaffAndVenue(dataSource);
    await app.close();
  });

  describe('AC 1–10: one shift timeline', () => {
    it('AC 1: the manager opens the first shift ever', async () => {
      clock.set('2026-12-09 18:00');
      const opened = await asManager('post', '/shifts').send({ note: 'กะดึก' }).expect(201);
      expect(opened.body.data).toEqual({
        id: expect.any(String),
        businessDate: '2026-12-09',
        windowStart: iso('2026-12-09 18:00'),
        openedAt: iso('2026-12-09 18:00'),
        openedByName: 'บีม',
        closedAt: null,
        closedByName: null,
        reviewedAt: null,
        reviewedByName: null,
        note: 'กะดึก',
        status: 'open',
      });
      shiftA = opened.body.data.id as string;
      const rows = await dataSource.query(`SELECT id, created_by, closed_at FROM shift`);
      expect(rows).toEqual([{ id: shiftA, created_by: managerId, closed_at: null }]);
    });

    it('AC 2: a second open while one is open → 409 SHIFT_ALREADY_OPEN with details, nothing written', async () => {
      clock.set('2026-12-09 18:05');
      const again = await asManager('post', '/shifts').send({}).expect(409);
      expect(again.body.code).toBe('SHIFT_ALREADY_OPEN');
      expect(again.body.data).toEqual({
        details: { shiftId: shiftA, openedByName: 'บีม', openedAt: iso('2026-12-09 18:00') },
      });
      expect(await shiftCount()).toBe(1);
    });

    it('AC 4–5: the live summary buckets by confirmed_via in the window; hand-confirmed list; open tabs', async () => {
      visits.c1 = await insertVisit('C1', 'closed', bkk('2026-12-09 17:00'));
      visits.c2 = await insertVisit('C2', 'closed', bkk('2026-12-09 19:30'));
      visits.c3 = await insertVisit('C3', 'open', bkk('2026-12-09 19:00'));
      visits.c4 = await insertVisit('C4', 'active', bkk('2026-12-09 18:30'));
      const c1 = visits.c1;
      pay.early = await insertPayment({ visitId: c1, amount: '100.00', method: 'cash', via: 'cash', paidAt: bkk('2026-12-09 17:59') });
      pay.slip18 = await insertPayment({ visitId: c1, amount: '1000.00', method: 'promptpay', via: 'slip_verify', paidAt: bkk('2026-12-09 18:00') });
      pay.slip19 = await insertPayment({ visitId: c1, amount: '200.00', method: 'promptpay', via: 'slip_verify', paidAt: bkk('2026-12-09 19:00') });
      pay.manual20 = await insertPayment({
        visitId: visits.c2,
        amount: '600.00',
        method: 'promptpay',
        via: 'manual',
        paidAt: bkk('2026-12-09 20:00'),
        updatedBy: tonId,
        reason: 'direct_transfer',
      });
      await insertPayment({ visitId: c1, amount: '300.00', method: 'promptpay', via: 'cash', paidAt: bkk('2026-12-09 21:00') });
      await insertPayment({ visitId: c1, amount: '50.00', method: 'cash', via: 'cash', paidAt: bkk('2026-12-09 21:30') });
      await insertPayment({
        visitId: c1,
        amount: '70.00',
        method: 'cash',
        via: 'cash',
        paidAt: bkk('2026-12-09 22:00'),
        createdAt: bkk('2026-12-09 17:00'),
      });
      await insertPayment({
        visitId: c1,
        amount: '900.00',
        method: 'promptpay',
        via: null,
        paidAt: null,
        status: 'pending',
        createdAt: bkk('2026-12-09 19:30'),
      });
      // Test-only state: a cancelled row stamped inside the window must still count for nothing.
      await insertPayment({
        visitId: c1,
        amount: '800.00',
        method: 'cash',
        via: 'cash',
        paidAt: bkk('2026-12-09 19:30'),
        status: 'cancelled',
        createdAt: bkk('2026-12-09 19:30'),
      });

      clock.set('2026-12-09 22:30');
      const current = (await asManager('get', '/shifts/current').expect(200)).body.data;
      expect(current.shift).toMatchObject({ id: shiftA, status: 'open', windowStart: iso('2026-12-09 18:00') });
      expect(current.summary).toEqual({
        transferVerified: '1200.00',
        transferManual: '600.00',
        cash: '420.00',
        total: '2220.00',
        manualCount: 1,
        manualUnchecked: 1,
      });
      expect(current.handConfirmed).toEqual([manual20Item(null)]);
      expect(current.openTabs).toEqual([
        { visitId: visits.c4, tableLabel: 'C4', openedAt: iso('2026-12-09 18:30') },
        { visitId: visits.c3, tableLabel: 'C3', openedAt: iso('2026-12-09 19:00') },
      ]);
    });

    it('AC 6: tick a hand-confirmed transfer; a repeat keeps the first tick; wrong targets → 404', async () => {
      clock.set('2026-12-09 22:40');
      const firstTick = { byName: 'บีม', at: iso('2026-12-09 22:40'), note: 'ตรวจกับแอปธนาคาร' };
      const ticked = await asManager('post', `/shifts/current/payments/${pay.manual20}/check`)
        .send({ note: 'ตรวจกับแอปธนาคาร' })
        .expect(200);
      expect(ticked.body.data).toEqual(manual20Item(firstTick));

      clock.set('2026-12-09 22:41');
      const reloaded = (await asManager('get', '/shifts/current').expect(200)).body.data;
      expect(reloaded.summary.manualUnchecked).toBe(0);

      clock.set('2026-12-09 22:45');
      const repeat = await asManager('post', `/shifts/current/payments/${pay.manual20}/check`).send({}).expect(200);
      expect(repeat.body.data).toEqual(manual20Item(firstTick));

      for (const target of [pay.slip18, pay.early, randomUUID(), 'not-a-uuid']) {
        const wrong = await asManager('post', `/shifts/current/payments/${target}/check`).send({}).expect(404);
        expect(wrong.body.code).toBe('NOT_FOUND');
      }
      expect(await checkRows(pay.manual20)).toHaveLength(1);
      expect(await scalar(`SELECT count(*)::int AS n FROM shift_payment_check`)).toBe(1);
    });

    it('AC 7: un-tick is a soft delete with one audit row; a re-tick is a new live row', async () => {
      clock.set('2026-12-09 22:50');
      const unticked = await asManager('delete', `/shifts/current/payments/${pay.manual20}/check`).expect(200);
      expect(unticked.body.data).toEqual(manual20Item(null));
      const [removed] = await checkRows(pay.manual20);
      expect(removed).toMatchObject({ deleted_by: managerId });
      expect(removed?.deleted_at).toEqual(bkk('2026-12-09 22:50'));
      expect(await auditUpdates(present(removed).id)).toBe(1);

      clock.set('2026-12-09 22:51');
      const again = await asManager('delete', `/shifts/current/payments/${pay.manual20}/check`).expect(200);
      expect(again.body.data).toEqual(manual20Item(null));
      expect(await checkRows(pay.manual20)).toEqual([removed]);
      expect(await auditUpdates(present(removed).id)).toBe(1);

      for (const target of [pay.slip18, randomUUID()]) {
        const wrong = await asManager('delete', `/shifts/current/payments/${target}/check`).expect(404);
        expect(wrong.body.code).toBe('NOT_FOUND');
      }

      clock.set('2026-12-09 22:55');
      const reticked = await asManager('post', `/shifts/current/payments/${pay.manual20}/check`).send({}).expect(200);
      expect(reticked.body.data).toEqual(manual20Item({ byName: 'บีม', at: iso('2026-12-09 22:55'), note: null }));
      const rows = await checkRows(pay.manual20);
      expect(rows).toHaveLength(2);
      expect(rows.filter((row) => row.deleted_at === null)).toHaveLength(1);
      expect(rows.find((row) => row.id === removed?.id)).toEqual(removed);
    });

    it('AC 8: close freezes the totals, the hand-confirmed list and the tick state', async () => {
      visits.c5 = await insertVisit('C5', 'closed', bkk('2026-12-09 22:30'));
      pay.manual23 = await insertPayment({
        visitId: visits.c5,
        amount: '600.00',
        method: 'promptpay',
        via: 'manual',
        paidAt: bkk('2026-12-09 23:00'),
        updatedBy: tonId,
        reason: 'direct_transfer',
      });

      clock.set('2026-12-10 02:10');
      const closed = await asManager('post', '/shifts/current/close').expect(200);
      closedA = closed.body.data as Record<string, unknown>;
      expect(closedA).toEqual({
        shift: {
          id: shiftA,
          businessDate: '2026-12-09',
          windowStart: iso('2026-12-09 18:00'),
          openedAt: iso('2026-12-09 18:00'),
          openedByName: 'บีม',
          closedAt: iso('2026-12-10 02:10'),
          closedByName: 'บีม',
          reviewedAt: null,
          reviewedByName: null,
          note: 'กะดึก',
          status: 'closed',
        },
        summary: {
          transferVerified: '1200.00',
          transferManual: '1200.00',
          cash: '420.00',
          total: '2820.00',
          manualCount: 2,
          manualUnchecked: 1,
        },
        handConfirmed: [
          manual20Item({ byName: 'บีม', at: iso('2026-12-09 22:55'), note: null }),
          {
            paymentId: pay.manual23,
            tableLabel: 'C5',
            amount: '600.00',
            confirmedByName: 'ต้น',
            confirmedAt: iso('2026-12-09 23:00'),
            reason: 'direct_transfer',
            note: null,
            checked: null,
          },
        ],
        openTabCount: 2,
      });
      const [row] = await dataSource.query(
        `SELECT total_transfer_verified, total_transfer_manual, total_cash, manual_count, manual_unchecked, closed_by, closed_at
         FROM shift WHERE id = $1`,
        [shiftA],
      );
      expect(row).toEqual({
        total_transfer_verified: '1200.00',
        total_transfer_manual: '1200.00',
        total_cash: '420.00',
        manual_count: 2,
        manual_unchecked: 1,
        closed_by: managerId,
        closed_at: bkk('2026-12-10 02:10'),
      });
    });

    it('AC 3: with no open shift, current / check / un-check / close → 409 NO_OPEN_SHIFT', async () => {
      const calls = [
        asManager('get', '/shifts/current'),
        asManager('post', `/shifts/current/payments/${pay.manual23}/check`).send({}),
        asManager('delete', `/shifts/current/payments/${pay.manual23}/check`),
        asManager('post', '/shifts/current/close'),
      ];
      for (const call of calls) {
        const response = await call.expect(409);
        expect(response.body.code).toBe('NO_OPEN_SHIFT');
      }
    });

    it('AC 9 (I-2): a payment change after close leaves the closed shift unchanged; tick is refused', async () => {
      await dataSource.query(`UPDATE payment SET status = 'refunded' WHERE id = $1`, [pay.slip19]);
      const detail = (await asManager('get', `/shifts/${shiftA}`).expect(200)).body.data;
      expect(detail.summary).toEqual(closedA.summary);
      expect(detail.handConfirmed).toEqual(closedA.handConfirmed);
      const tick = await asManager('post', `/shifts/current/payments/${pay.manual23}/check`).send({}).expect(409);
      expect(tick.body.code).toBe('NO_OPEN_SHIFT');
    });

    it('AC 10: the next shift window starts at the previous close (contiguous)', async () => {
      await insertPayment({ visitId: visits.c1, amount: '80.00', method: 'cash', via: 'cash', paidAt: bkk('2026-12-10 02:15') });
      clock.set('2026-12-10 02:20');
      const opened = (await asManager('post', '/shifts').send({}).expect(201)).body.data;
      expect(opened).toMatchObject({
        windowStart: iso('2026-12-10 02:10'),
        openedAt: iso('2026-12-10 02:20'),
        businessDate: '2026-12-09',
        status: 'open',
      });

      clock.set('2026-12-10 02:30');
      const current = (await asManager('get', '/shifts/current').expect(200)).body.data;
      expect(current.shift.id).toBe(opened.id);
      expect(current.summary).toEqual({
        transferVerified: '0.00',
        transferManual: '0.00',
        cash: '80.00',
        total: '80.00',
        manualCount: 0,
        manualUnchecked: 0,
      });
      expect((await asManager('get', `/shifts/${shiftA}`).expect(200)).body.data).toEqual(closedA);
    });
  });

  describe('AC 2 + AC 11: races (3× each)', () => {
    it('closes the shift left open by the timeline', async () => {
      clock.set('2026-12-10 03:00');
      await asManager('post', '/shifts/current/close').expect(200);
    });

    it('AC 2: two opens at once with none open → [201, 409], exactly one open row', async () => {
      for (let round = 0; round < 3; round += 1) {
        clock.advance(10);
        const results = await Promise.all([asManager('post', '/shifts').send({}), asOwner('post', '/shifts').send({})]);
        expect(statuses(results)).toEqual([201, 409]);
        const conflict = results.find((result) => result.status === 409);
        expect(conflict?.body.code).toBe('SHIFT_ALREADY_OPEN');
        expect(conflict?.body.data).toEqual({
          details: { shiftId: expect.any(String), openedByName: expect.any(String), openedAt: expect.any(String) },
        });
        expect(await openCount()).toBe(1);
        clock.advance(10);
        await asManager('post', '/shifts/current/close').expect(200);
      }
    });

    it('AC 11: two closes at once → [200, 409 NO_OPEN_SHIFT], totals written once', async () => {
      for (let round = 0; round < 3; round += 1) {
        const shiftId = await openShift();
        await manualNow();
        clock.advance(10);
        const closeAt = clock.now();
        const results = await Promise.all([
          asManager('post', '/shifts/current/close'),
          asOwner('post', '/shifts/current/close'),
        ]);
        expect(statuses(results)).toEqual([200, 409]);
        expect(results.find((result) => result.status === 409)?.body.code).toBe('NO_OPEN_SHIFT');
        const [row] = await dataSource.query(
          `SELECT total_transfer_manual, manual_count, manual_unchecked, closed_at FROM shift WHERE id = $1`,
          [shiftId],
        );
        expect(row).toEqual({ total_transfer_manual: '100.00', manual_count: 1, manual_unchecked: 1, closed_at: closeAt });
        expect(await openCount()).toBe(0);
      }
    });

    it('AC 11: two ticks at once on one payment → both 200, one live row', async () => {
      for (let round = 0; round < 3; round += 1) {
        const shiftId = await openShift();
        const paymentId = await manualNow();
        clock.advance(5);
        const results = await Promise.all([
          asManager('post', `/shifts/current/payments/${paymentId}/check`).send({}),
          asOwner('post', `/shifts/current/payments/${paymentId}/check`).send({}),
        ]);
        expect(statuses(results)).toEqual([200, 200]);
        expect(results[0]?.body.data.checked).toEqual(results[1]?.body.data.checked);
        expect(await liveTicks(shiftId, paymentId)).toBe(1);
        clock.advance(5);
        await asManager('post', '/shifts/current/close').expect(200);
      }
    });

    it('AC 11: tick and close at once → unchecked always = count − live ticks', async () => {
      for (let round = 0; round < 3; round += 1) {
        const shiftId = await openShift();
        const paymentId = await manualNow();
        clock.advance(5);
        const [check, close] = await Promise.all([
          asManager('post', `/shifts/current/payments/${paymentId}/check`).send({}),
          asOwner('post', '/shifts/current/close'),
        ]);
        expect(close?.status).toBe(200);
        expect([200, 409]).toContain(check?.status);
        if (check?.status === 409) expect(check.body.code).toBe('NO_OPEN_SHIFT');
        const [row] = await dataSource.query(`SELECT manual_count, manual_unchecked FROM shift WHERE id = $1`, [shiftId]);
        const live = await liveTicks(shiftId, paymentId);
        expect(live).toBe(check?.status === 200 ? 1 : 0);
        expect(row.manual_count).toBe(1);
        expect(row.manual_unchecked).toBe(row.manual_count - live);
      }
    });

    it('AC 11: two reviews at once on a closed shift → both 200, one reviewer stored', async () => {
      for (let round = 0; round < 3; round += 1) {
        const shiftId = await openShift();
        clock.advance(5);
        await asManager('post', '/shifts/current/close').expect(200);
        clock.advance(5);
        const results = await Promise.all([
          asOwner('post', `/shifts/${shiftId}/review`).send({ note: 'r-owner' }),
          asManager('post', `/shifts/${shiftId}/review`).send({ note: 'r-manager' }),
        ]);
        expect(statuses(results)).toEqual([200, 200]);
        const first = results[0]?.body.data;
        const second = results[1]?.body.data;
        expect(first.reviewedByName).toBe(second.reviewedByName);
        expect(first.reviewedAt).toBe(second.reviewedAt);
        expect(first.note).toBe(second.note);
        const [row] = await dataSource.query(`SELECT reviewed_by, note FROM shift WHERE id = $1`, [shiftId]);
        expect(row.note).toBe(first.note);
        expect(row.reviewed_by).not.toBeNull();
      }
    });
  });

  describe('AC 12: review', () => {
    it('first review wins; open shift → 409; unknown / non-uuid → 404', async () => {
      clock.set('2026-12-11 18:00');
      const open = (await asManager('post', '/shifts').send({}).expect(201)).body.data;

      clock.set('2026-12-11 18:10');
      const reviewed = await asOwner('post', `/shifts/${shiftA}/review`).send({ note: 'ok' }).expect(200);
      expect(reviewed.body.data).toMatchObject({
        id: shiftA,
        status: 'closed',
        reviewedByName: 'เจ้าของร้าน',
        reviewedAt: iso('2026-12-11 18:10'),
        note: 'ok',
      });

      clock.set('2026-12-11 18:20');
      const again = await asManager('post', `/shifts/${shiftA}/review`).send({ note: 'x' }).expect(200);
      expect(again.body.data).toEqual(reviewed.body.data);

      const notClosed = await asOwner('post', `/shifts/${open.id}/review`).send({}).expect(409);
      expect(notClosed.body.code).toBe('SHIFT_NOT_CLOSED');
      for (const id of [randomUUID(), 'not-a-uuid']) {
        const missing = await asOwner('post', `/shifts/${id}/review`).send({}).expect(404);
        expect(missing.body.code).toBe('NOT_FOUND');
      }
    });
  });

  describe('AC 13: history', () => {
    it('lists by business date, newest first, with summaries; bad ranges → 400; unknown id → 404', async () => {
      clock.set('2026-12-19 10:00');
      await asManager('post', '/shifts/current/close').expect(200);
      const ids: string[] = [];
      for (const day of ['20', '21', '22']) {
        clock.set(`2026-12-${day} 18:00`);
        ids.push(await openShift());
        clock.set(`2026-12-${day} 23:00`);
        await asManager('post', '/shifts/current/close').expect(200);
      }
      clock.set('2026-12-23 18:00');
      const openId = await openShift();
      await insertPayment({ visitId: visits.c1, amount: '50.00', method: 'cash', via: 'cash', paidAt: bkk('2026-12-23 19:00') });
      clock.set('2026-12-23 20:00');

      const late = (await asOwner('get', '/shifts?from=2026-12-20&to=2026-12-31').expect(200)).body.data;
      expect(late.items.map((item: { id: string }) => item.id)).toEqual([openId, ...ids.reverse()]);
      expect(late.items[0]).toMatchObject({ status: 'open', summary: { cash: '50.00', total: '50.00' } });
      for (const item of late.items.slice(1)) {
        expect(item).toMatchObject({
          status: 'closed',
          summary: {
            transferVerified: '0.00',
            transferManual: '0.00',
            cash: '0.00',
            total: '0.00',
            manualCount: 0,
            manualUnchecked: 0,
          },
        });
      }

      const month = (await asOwner('get', '/shifts?from=2026-12-01&to=2026-12-31').expect(200)).body.data;
      const openedAt = month.items.map((item: { openedAt: string }) => item.openedAt);
      expect(openedAt).toEqual([...openedAt].sort().reverse());
      expect(month.items).toHaveLength(await scalar(`SELECT count(*)::int AS n FROM shift`));
      expect(month.items.every((item: { summary?: unknown }) => item.summary !== undefined)).toBe(true);

      for (const query of ['from=2026-12-31&to=2026-12-01', 'from=2026-12-01', 'from=2026-09-01&to=2026-12-31']) {
        const bad = await asOwner('get', `/shifts?${query}`).expect(400);
        expect(bad.body.code).toBe('VALIDATION_ERROR');
      }
      const missing = await asOwner('get', `/shifts/${randomUUID()}`).expect(404);
      expect(missing.body.code).toBe('NOT_FOUND');
    });
  });

  describe('AC 14: permissions', () => {
    it('staff get 403 on all 8 routes; manager and owner are let through', async () => {
      const paymentId = randomUUID();
      const routes: Array<[Method, string]> = [
        ['post', '/shifts'],
        ['get', '/shifts/current'],
        ['post', `/shifts/current/payments/${paymentId}/check`],
        ['delete', `/shifts/current/payments/${paymentId}/check`],
        ['get', '/shifts?from=2026-12-01&to=2026-12-31'],
        ['get', `/shifts/${shiftA}`],
        ['post', `/shifts/${shiftA}/review`],
        ['post', '/shifts/current/close'],
      ];
      for (const [method, path] of routes) {
        expect(await withBody(asCashier(method, path), method)).toBe(403);
        for (const token of [managerToken, ownerToken]) {
          const allowed = await withBody(as(token, method, path), method);
          expect(allowed).not.toBe(403);
          expect(allowed).toBeLessThan(500);
        }
      }
    });
  });

  describe('AC 15: booking deposits count in the checkout shift', () => {
    it('a hand-confirmed whole part counts as the bill; a held cash part counts in full', async () => {
      clock.set('2026-12-24 15:00');
      const transferDeposit = await arrivedWithDeposit('600.00', 'promptpay', 'T1');
      const cashDeposit = await arrivedWithDeposit('600.00', 'cash', 'T2');
      await priceAt(await placeBeer(transferDeposit.visitId), '450.00');
      await priceAt(await placeBeer(cashDeposit.visitId), '2450.00');

      clock.set('2026-12-24 18:00');
      await openShift();
      clock.set('2026-12-24 19:00');
      const before = (await asManager('get', '/shifts/current').expect(200)).body.data;

      clock.set('2026-12-24 19:30');
      await checkout(transferDeposit.visitId, {
        method: 'cash',
        mode: 'merge',
        refund: { method: 'cash', note: 'ทอนเงินสด', amount: '150.00' },
      }).expect(201);
      clock.set('2026-12-24 19:40');
      await checkout(cashDeposit.visitId, { method: 'cash', mode: 'merge' }).expect(201);

      clock.set('2026-12-24 20:00');
      const after = (await asManager('get', '/shifts/current').expect(200)).body.data;
      expect(satang(after.summary.transferManual) - satang(before.summary.transferManual)).toBe(45_000);
      expect(satang(after.summary.cash) - satang(before.summary.cash)).toBe(245_000);
      expect(satang(after.summary.transferVerified)).toBe(satang(before.summary.transferVerified));
      expect(satang(after.summary.total) - satang(before.summary.total)).toBe(290_000);
      expect(after.summary.manualCount - before.summary.manualCount).toBe(1);

      const known = new Set(before.handConfirmed.map((item: { paymentId: string }) => item.paymentId));
      const added = after.handConfirmed.filter((item: { paymentId: string }) => !known.has(item.paymentId));
      expect(added).toEqual([
        {
          paymentId: expect.any(String),
          tableLabel: 'T1',
          amount: '450.00',
          confirmedByName: 'แคชเชียร์',
          confirmedAt: iso('2026-12-24 19:30'),
          reason: null,
          note: null,
          checked: null,
        },
      ]);
    });
  });

  // ---- fixtures ----

  function manual20Item(checked: { byName: string; at: string; note: string | null } | null): Record<string, unknown> {
    return {
      paymentId: pay.manual20,
      tableLabel: 'C2',
      amount: '600.00',
      confirmedByName: 'ต้น',
      confirmedAt: iso('2026-12-09 20:00'),
      reason: 'direct_transfer',
      note: null,
      checked,
    };
  }

  async function openShift(): Promise<string> {
    const opened = await asManager('post', '/shifts').send({}).expect(201);
    return opened.body.data.id as string;
  }

  /** A hand-confirmed 100.00 transfer paid at the Clock's now, on the C1 visit. */
  async function manualNow(): Promise<string> {
    return insertPayment({
      visitId: visits.c1,
      amount: '100.00',
      method: 'promptpay',
      via: 'manual',
      paidAt: clock.now(),
      updatedBy: tonId,
      reason: 'direct_transfer',
    });
  }

  async function insertVisit(label: string, state: 'open' | 'active' | 'closed', openedAt: Date): Promise<string> {
    const rows: Array<{ id: string }> = await dataSource.query(
      `INSERT INTO visit (table_seat_id, state, opened_at, closed_at)
       SELECT id, $2::visit_state, $3, CASE WHEN $2 = 'closed' THEN $3::timestamptz END FROM table_seat WHERE label = $1
       RETURNING id`,
      [label, state, openedAt],
    );
    const id = rows[0]?.id;
    if (!id) throw new Error(`visit on ${label} not inserted`);
    return id;
  }

  async function insertPayment(fixture: PaymentFixture): Promise<string> {
    const rows: Array<{ id: string }> = await dataSource.query(
      `INSERT INTO payment (visit_id, amount, method, status, confirmed_via, paid_at, attempt_id, updated_by, status_reason, created_at)
       VALUES ($1, $2, $3::payment_method, $4::payment_status, $5::payment_confirmed_via, $6, uuid_generate_v4(), $7, $8, $9)
       RETURNING id`,
      [
        fixture.visitId,
        fixture.amount,
        fixture.method,
        fixture.status ?? 'completed',
        fixture.via,
        fixture.paidAt,
        fixture.updatedBy ?? null,
        fixture.reason ?? null,
        fixture.createdAt ?? fixture.paidAt ?? clock.now(),
      ],
    );
    const id = rows[0]?.id;
    if (!id) throw new Error('payment not inserted');
    return id;
  }

  async function checkRows(paymentId: string): Promise<Array<{ id: string; deleted_at: Date | null; deleted_by: string | null }>> {
    return dataSource.query(
      `SELECT id, deleted_at, deleted_by FROM shift_payment_check WHERE payment_id = $1 ORDER BY created_at, id`,
      [paymentId],
    );
  }

  async function auditUpdates(entityId: string): Promise<number> {
    return scalar(
      `SELECT count(*)::int AS n FROM audit_log WHERE entity = 'shift_payment_check' AND entity_id = '${entityId}' AND action = 'UPDATE'`,
    );
  }

  async function liveTicks(shiftId: string, paymentId: string): Promise<number> {
    return scalar(
      `SELECT count(*)::int AS n FROM shift_payment_check
       WHERE shift_id = '${shiftId}' AND payment_id = '${paymentId}' AND deleted_at IS NULL`,
    );
  }

  async function shiftCount(): Promise<number> {
    return scalar(`SELECT count(*)::int AS n FROM shift`);
  }

  async function openCount(): Promise<number> {
    return scalar(`SELECT count(*)::int AS n FROM shift WHERE closed_at IS NULL`);
  }

  async function scalar(sql: string): Promise<number> {
    const rows: Array<{ n: number }> = await dataSource.query(sql);
    return present(rows[0]).n;
  }

  function present<T>(value: T | undefined): T {
    if (value === undefined) throw new Error('expected a row');
    return value;
  }

  function statuses(results: ReadonlyArray<{ status: number }>): number[] {
    return results.map((result) => result.status).sort((a, b) => a - b);
  }

  function satang(amount: string): number {
    return Math.round(Number(amount) * 100);
  }

  async function withBody(call: request.Test, method: Method): Promise<number> {
    const response = method === 'post' ? await call.send({}) : await call;
    return response.status;
  }

  // Copied from checkout-deposit.e2e-spec.ts (not shared), with booking dates built from the test Clock.
  async function arrivedWithDeposit(amount: string, method: DepositMethod, label: string): Promise<Arrived> {
    dayCounter += 1;
    const reservationId = await requestSeats(dayCounter);
    await asCashier('post', `/reservations/${reservationId}/confirm`)
      .send({ tableSeatIds: [await seatId(label)], releaseAt: null, depositAmount: amount })
      .expect(200);
    await asCashier('post', `/reservations/${reservationId}/deposit/record`).send({ method }).expect(200);
    const arrived = await asCashier('post', `/reservations/${reservationId}/arrive`)
      .send({ tableSeatId: await seatId(label) })
      .expect(200);
    const deposits: Array<{ id: string }> = await dataSource.query(
      `SELECT id FROM reservation_payment WHERE reservation_id = $1 AND kind = 'deposit'`,
      [reservationId],
    );
    const depositId = deposits[0]?.id;
    if (!depositId) throw new Error('deposit row missing');
    return { reservationId, visitId: arrived.body.data.visitId as string, depositId };
  }

  async function requestSeats(day: number): Promise<string> {
    requestCounter += 1;
    const response = await request(app.getHttpServer())
      .post(REQUEST_ROUTE)
      .set('X-Forwarded-For', `198.51.100.${requestCounter}`)
      .send({
        guestName: 'ทดสอบ',
        guestPhone: `08000000${String(requestCounter).padStart(2, '0')}`,
        consent: true,
        turnstileToken: TURNSTILE_TOKEN,
        scope: 'seats',
        startsAt: bookingAt(day, '20:00'),
        headcount: 4,
        note: null,
      })
      .expect(201);
    return response.body.data.id as string;
  }

  /** `days` after the test Clock's Bangkok date, at `hhmm` Bangkok. */
  function bookingAt(days: number, hhmm: string): string {
    const today = new Date(clock.now().getTime() + 7 * 3600 * 1000).toISOString().slice(0, 10);
    const date = new Date(Date.parse(`${today}T00:00:00Z`) + days * 24 * 3600 * 1000).toISOString().slice(0, 10);
    return new Date(`${date}T${hhmm}:00+07:00`).toISOString();
  }

  async function placeBeer(visitId: string): Promise<string> {
    const variants: Array<{ id: string }> = await dataSource.query(
      `SELECT v.id FROM menu_item_variant v
       JOIN menu_item i ON i.id = v.menu_item_id
       WHERE i.name = 'ช้างดราฟต์' AND v.name = 'ปกติ'`,
    );
    const response = await asCashier('post', `/visits/${visitId}/orders`)
      .send({ items: [{ variantId: variants[0]?.id, quantity: 1 }] })
      .expect(201);
    return response.body.data.id as string;
  }

  async function priceAt(orderId: string, amount: string): Promise<void> {
    await dataSource.query(
      `UPDATE order_item SET unit_price_snapshot = $2
       WHERE ticket_id IN (SELECT id FROM order_ticket WHERE order_id = $1)`,
      [orderId, amount],
    );
  }

  function checkout(visitId: string, body: Body): request.Test {
    return asCashier('post', `/visits/${visitId}/payments`).send(body);
  }

  async function seatId(label: string): Promise<string> {
    const rows: Array<{ id: string }> = await dataSource.query(`SELECT id FROM table_seat WHERE label = $1`, [label]);
    const id = rows[0]?.id;
    if (!id) throw new Error(`${label} missing`);
    return id;
  }

  function as(token: string, method: Method, path: string): request.Test {
    return request(app.getHttpServer())[method](`/api${path}`).set({ Authorization: `Bearer ${token}` });
  }

  function asOwner(method: Method, path: string): request.Test {
    return as(ownerToken, method, path);
  }

  function asManager(method: Method, path: string): request.Test {
    return as(managerToken, method, path);
  }

  function asCashier(method: Method, path: string): request.Test {
    return as(cashierToken, method, path);
  }
});
