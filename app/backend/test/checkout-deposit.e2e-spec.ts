import './set-auth-env.js';
import { randomUUID } from 'node:crypto';
import { Injectable, type INestApplication } from '@nestjs/common';
import { getQueueToken } from '@nestjs/bullmq';
import { Test } from '@nestjs/testing';
import type { Queue } from 'bullmq';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/bootstrap/configure-app.js';
import { seedMenu } from '../src/cli/seed-menu-catalog.js';
import { seedVenue } from '../src/cli/seed-venue.js';
import { ITurnstileVerifier } from '../src/modules/events/domain/ports/turnstile-verifier.port.js';
import { PaymentService } from '../src/modules/payment/application/payment.service.js';
import { PAYMENT_EXPIRY_QUEUE } from '../src/modules/payment/application/payment.types.js';
import { promptPayPayload } from '../src/modules/payment/application/promptpay-payload.js';
import {
  SlipVerifier,
  type SlipVerifyResult,
} from '../src/modules/payment/domain/ports/slip-verifier.port.js';
import { RedisService } from '../src/providers/redis/redis.service.js';
import { asGuest, startGuest } from './customer-fixtures.js';
import { clearStaffAndVenue, insertStaff, staffSession } from './staff-session.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const BANGKOK_OFFSET_MS = 7 * 60 * 60 * 1000;
const TOKEN = 'XXXX.DUMMY.TOKEN.XXXX';
const REQUEST_ROUTE = '/api/public/reservation-requests';

type Body = Record<string, unknown>;
type Method = 'get' | 'post';
type DepositMethod = 'cash' | 'promptpay';

interface Arrived {
  reservationId: string;
  visitId: string;
  depositId: string;
  seatLabel: string;
}

interface PaymentRow {
  id: string;
  part_no: number;
  amount: string;
  method: string;
  status: string;
  confirmed_via: string | null;
  status_reason: string | null;
  paid_at: Date | null;
  reservation_payment_id: string | null;
  slip_trans_ref: string | null;
  qr_payload: string | null;
  expires_at: Date | null;
  attempt_id: string;
}

class PassingTurnstileVerifier implements ITurnstileVerifier {
  public async verify(): Promise<boolean> {
    return true;
  }
}

@Injectable()
class ScriptedSlipVerifier implements SlipVerifier {
  public next: SlipVerifyResult = { kind: 'unavailable' };
  public queue: SlipVerifyResult[] = [];
  public calls = 0;

  public async verify(): Promise<SlipVerifyResult> {
    this.calls += 1;
    const queued = this.queue.shift();
    if (queued) return queued;
    return this.next;
  }
}

function verified(
  amount: string,
  receiverMatch: 'matched' | 'not_matched' | 'unknown' = 'matched',
  transRef = 'CO-1',
): SlipVerifyResult {
  return { kind: 'verified', transRef, amount, receiverMatch };
}

function bangkokDay(days: number): string {
  return new Date(Date.now() + BANGKOK_OFFSET_MS + days * DAY_MS).toISOString().slice(0, 10);
}

function local(days: number, hhmm: string): string {
  return new Date(`${bangkokDay(days)}T${hhmm}:00+07:00`).toISOString();
}

describe('Checkout with a booking deposit (e2e, BRIEF-109 AC 1-11, 15, 16)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let ownerToken: string;
  let staffId: string;
  let staffToken: string;
  let requestCounter = 0;
  let dayCounter = 0;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ITurnstileVerifier)
      .useValue(new PassingTurnstileVerifier())
      .overrideProvider(SlipVerifier)
      .useClass(ScriptedSlipVerifier)
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    await app.listen(0, '127.0.0.1');
    dataSource = app.get(DataSource);
    await dataSource.runMigrations();
  });

  afterAll(async () => {
    await clearStaffAndVenue(dataSource);
    await app.close();
  });

  beforeEach(async () => {
    requestCounter = 0;
    dayCounter = 0;
    await clearStaffAndVenue(dataSource);
    await app.get(RedisService).client.flushdb();
    ownerToken = (await staffSession(app, await insertStaff(dataSource, 'Owner', 'เจ้าของ'))).accessToken;
    staffId = await insertStaff(dataSource, 'Staff', 'พนักงาน');
    staffToken = (await staffSession(app, staffId)).accessToken;
    await seedVenue(dataSource);
    await seedMenu(dataSource);
    await dataSource.query(`UPDATE venue SET promptpay_id = '0812345678', promptpay_id_type = 'mobile'`);
    const slips = verifier();
    slips.calls = 0;
    slips.queue = [];
    slips.next = { kind: 'unavailable' };
  });

  describe('AC 1: deposit on the staff visit detail', () => {
    it('shows a paid deposit, then applied after checkout; null for a walk-in and a pending deposit', async () => {
      const paid = await arrivedWithDeposit('600.00', 'cash', 'T1');
      await priceAt(await placeBeer(paid.visitId), '450.00');
      expect((await visitDetail(paid.visitId)).deposit).toEqual({
        reservationPaymentId: paid.depositId,
        amount: '600.00',
        status: 'paid',
      });

      await checkout(paid.visitId, refundBody('150.00')).expect(201);
      expect((await visitDetail(paid.visitId)).deposit).toEqual({
        reservationPaymentId: paid.depositId,
        amount: '600.00',
        status: 'applied',
      });

      const walkIn = await openSeat('T2');
      expect((await visitDetail(walkIn)).deposit).toBeNull();

      const pending = await arrivedWithDeposit('600.00', null, 'T3');
      expect((await visitDetail(pending.visitId)).deposit).toBeNull();
    });
  });

  describe('AC 2: deposit at least the bill', () => {
    it('writes one completed part, links the orders, records the change and applies the deposit', async () => {
      const arrived = await arrivedWithDeposit('600.00', 'cash', 'T1');
      const orderId = await placeBeer(arrived.visitId);
      await priceAt(orderId, '450.00');

      const created = await checkout(arrived.visitId, refundBody('150.00')).expect(201);
      expect(created.body.data.parts).toHaveLength(1);
      const part = created.body.data.parts[0];
      expect(part).toMatchObject({
        amount: '450.00',
        status: 'completed',
        method: 'cash',
        confirmedVia: 'cash',
        slipTransRef: null,
        partNo: 1,
        partCount: 1,
      });
      expect(part.paidAt).not.toBeNull();

      const [row] = await paymentRows(arrived.visitId);
      expect(row?.reservation_payment_id).toBe(arrived.depositId);
      expect(row?.slip_trans_ref).toBeNull();
      const links: Array<{ order_id: string }> = await dataSource.query(
        `SELECT order_id FROM payment_order WHERE payment_id = $1`,
        [part.id],
      );
      expect(links.map((link) => link.order_id)).toEqual([orderId]);

      const refunds = await refundRows(arrived.visitId);
      expect(refunds).toEqual([
        { payment_id: part.id, amount: '150.00', method: 'cash', note: 'ทอนเงินสด', created_by: staffId },
      ]);
      expect(await depositStatus(arrived.depositId)).toBe('applied');
      expect(await appliedAudits(arrived.depositId)).toEqual([
        {
          status: { from: 'paid', to: 'applied' },
          paymentId: { from: null, to: part.id },
          refundAmount: { from: null, to: '150.00' },
        },
      ]);
      const bill = (await visitDetail(arrived.visitId)).bill;
      expect(bill).toMatchObject({ remaining: '0.00', locked: false });
    });
  });

  describe('AC 3: refund checks and an exact deposit', () => {
    it('refuses a missing refund (400) and a stale refund amount (409 BILL_CHANGED), writing nothing', async () => {
      const arrived = await arrivedWithDeposit('600.00', 'cash', 'T1');
      await priceAt(await placeBeer(arrived.visitId), '450.00');

      const missing = await checkout(arrived.visitId, { method: 'cash', mode: 'merge' });
      expect(missing.status).toBe(400);
      expect(missing.body.code).toBe('VALIDATION_ERROR');

      const stale = await checkout(arrived.visitId, refundBody('200.00'));
      expect(stale.status).toBe(409);
      expect(stale.body.code).toBe('BILL_CHANGED');

      expect(await paymentRows(arrived.visitId)).toHaveLength(0);
      expect(await refundRows(arrived.visitId)).toHaveLength(0);
      expect(await depositStatus(arrived.depositId)).toBe('paid');
      expect(await appliedAudits(arrived.depositId)).toHaveLength(0);
    });

    it('pays an exact bill with the deposit and no refund row', async () => {
      const arrived = await arrivedWithDeposit('600.00', 'cash', 'T1');
      await priceAt(await placeBeer(arrived.visitId), '600.00');

      const created = await checkout(arrived.visitId, { method: 'cash', mode: 'merge' }).expect(201);
      expect(created.body.data.parts).toHaveLength(1);
      expect(created.body.data.parts[0]).toMatchObject({ amount: '600.00', status: 'completed' });
      expect(await refundRows(arrived.visitId)).toHaveLength(0);
      expect(await depositStatus(arrived.depositId)).toBe('applied');
    });

    it('takes the deposit method on a promptpay request without checking PromptPay or making a QR', async () => {
      const arrived = await arrivedWithDeposit('600.00', 'cash', 'T1');
      await priceAt(await placeBeer(arrived.visitId), '450.00');
      await dataSource.query(`UPDATE venue SET promptpay_id = NULL, promptpay_id_type = NULL`);

      const created = await checkout(arrived.visitId, {
        method: 'promptpay',
        mode: 'merge',
        refund: { method: 'cash', note: 'ทอนเงินสด', amount: '150.00' },
      }).expect(201);
      expect(created.body.data.parts).toHaveLength(1);
      expect(created.body.data.parts[0]).toMatchObject({
        amount: '450.00',
        status: 'completed',
        method: 'cash',
        qrPayload: null,
        expiresAt: null,
      });
      expect(await depositStatus(arrived.depositId)).toBe('applied');
    });
  });

  describe('AC 4: deposit smaller than the bill', () => {
    it('holds the deposit part pending beside a QR part for the rest', async () => {
      const arrived = await arrivedWithDeposit('600.00', 'promptpay', 'T1');
      await priceAt(await placeBeer(arrived.visitId), '2450.00');

      const created = await checkout(arrived.visitId, { method: 'promptpay', mode: 'merge' }).expect(201);
      expect(created.body.data.total).toBe('2450.00');
      const [first, second] = created.body.data.parts;
      expect(created.body.data.parts).toHaveLength(2);
      expect(first).toMatchObject({
        partNo: 1,
        partCount: 2,
        amount: '600.00',
        status: 'pending',
        method: 'promptpay',
        confirmedVia: null,
        qrPayload: null,
        expiresAt: null,
      });
      expect(second).toMatchObject({
        partNo: 2,
        partCount: 2,
        amount: '1850.00',
        status: 'pending',
        method: 'promptpay',
        qrPayload: promptPayPayload('0812345678', 'mobile', '1850.00'),
      });
      expect(second.expiresAt).not.toBeNull();

      const rows = await paymentRows(arrived.visitId);
      expect(rows.map((row) => row.reservation_payment_id)).toEqual([arrived.depositId, null]);
      expect(await jobCount(first.id)).toBe(0);
      expect(await jobCount(second.id)).toBe(1);
      expect(await depositStatus(arrived.depositId)).toBe('paid');
      expect((await visitDetail(arrived.visitId)).bill.locked).toBe(true);
    });
  });

  describe('AC 5: the rest completes', () => {
    it('completes part 1 and applies the deposit when part 2 passes slip verify', async () => {
      const { arrived, parts } = await heldCheckout('T1');
      verifier().next = verified('1850.00', 'matched', 'CO-1');
      await asStaff('post', `/payments/${parts[1]}/verify-slip`).send({ payload: 'QR-CO-1' }).expect(200);

      await expectPairCompleted(arrived, 'manual');
      const slips: Array<{ owner_type: string; owner_id: string }> = await dataSource.query(
        `SELECT owner_type, owner_id FROM used_slip WHERE slip_trans_ref = 'CO-1'`,
      );
      expect(slips).toEqual([{ owner_type: 'payment', owner_id: parts[1] }]);
    });

    it('completes part 1 and applies the deposit when part 2 is marked paid', async () => {
      const { arrived, parts } = await heldCheckout('T2');
      await asOwner('post', `/payments/${parts[1]}/mark-paid`)
        .send({ via: 'manual', reason: 'direct_transfer' })
        .expect(200);
      await expectPairCompleted(arrived, 'manual');
    });

    it('completes both parts at once when the rest is paid in cash', async () => {
      const arrived = await arrivedWithDeposit('600.00', 'cash', 'T3');
      await priceAt(await placeBeer(arrived.visitId), '2450.00');
      const created = await checkout(arrived.visitId, { method: 'cash', mode: 'merge' }).expect(201);
      expect(created.body.data.parts).toHaveLength(2);
      expect(created.body.data.parts.map((part: { status: string }) => part.status)).toEqual([
        'completed',
        'completed',
      ]);
      await expectPairCompleted(arrived, 'cash');
    });
  });

  describe('AC 6: the rest is cancelled or expires', () => {
    it('cancels part 1 with a staff cancel of part 2, and a new checkout applies the deposit again', async () => {
      const { arrived, parts, attemptId } = await heldCheckout('T1');
      await asStaff('post', `/payments/${parts[1]}/cancel`).expect(200);
      await expectPairReleased(arrived, 'staff_cancel');
      await expectHeldAgain(arrived, attemptId);
    });

    it('cancels part 1 when part 2 expires, and a new checkout applies the deposit again', async () => {
      const { arrived, parts, attemptId } = await heldCheckout('T2');
      await expireNow(parts[1]);
      await expectPairReleased(arrived, 'expired');
      await expectHeldAgain(arrived, attemptId);
    });
  });

  describe('AC 7: part 1 is never acted on directly', () => {
    it('refuses cancel, mark-paid, verify-slip and the guest transfer bell on part 1', async () => {
      const { arrived, parts } = await heldCheckout('T1');
      const guest = await startGuest(app, await seatQr(arrived.seatLabel));

      const cancel = await asStaff('post', `/payments/${parts[0]}/cancel`);
      const markPaid = await asOwner('post', `/payments/${parts[0]}/mark-paid`).send({ via: 'cash' });
      const slip = await asStaff('post', `/payments/${parts[0]}/verify-slip`).send({ payload: 'QR-P1' });
      const notify = await asGuest(app, 'post', `/payments/${parts[0]}/notify-transfer`, guest).send({});
      for (const response of [cancel, markPaid, slip, notify]) {
        expect(response.status).toBe(409);
        expect(response.body.code).toBe('INVALID_STATE_TRANSITION');
      }
      expect(verifier().calls).toBe(0);
      const statuses = (await paymentRows(arrived.visitId)).map((row) => row.status);
      expect(statuses).toEqual(['pending', 'pending']);
      expect(await depositStatus(arrived.depositId)).toBe('paid');
      const seats: Array<{ staff_called_at: Date | null }> = await dataSource.query(
        `SELECT staff_called_at FROM table_seat WHERE label = $1`,
        [arrived.seatLabel],
      );
      expect(seats[0]?.staff_called_at).toBeNull();
    });
  });

  describe('AC 8: stale or missing deposit id', () => {
    it('refuses a deposit already applied, and applies a paid deposit sent without its id', async () => {
      const applied = await arrivedWithDeposit('600.00', 'cash', 'T1');
      await priceAt(await placeBeer(applied.visitId), '450.00');
      await checkout(applied.visitId, refundBody('150.00')).expect(201);
      await placeBeer(applied.visitId);
      const stale = await checkout(applied.visitId, {
        method: 'cash',
        mode: 'merge',
        reservationPaymentId: applied.depositId,
      });
      expect(stale.status).toBe(409);
      expect(stale.body.code).toBe('DEPOSIT_ALREADY_APPLIED');

      const sent = await arrivedWithDeposit('600.00', 'cash', 'T2');
      await priceAt(await placeBeer(sent.visitId), '450.00');
      await checkout(sent.visitId, { ...refundBody('150.00'), reservationPaymentId: sent.depositId }).expect(201);
      expect(await depositStatus(sent.depositId)).toBe('applied');
    });
  });

  describe('AC 9: the guest phone and the in-flight guard', () => {
    it('refuses a guest payment on a deposit visit and keeps a walk-in guest payment working', async () => {
      const arrived = await arrivedWithDeposit('600.00', 'cash', 'T1');
      await priceAt(await placeBeer(arrived.visitId), '450.00');
      const guest = await startGuest(app, await seatQr('T1'));
      const refused = await guestPay(guest);
      expect(refused.status).toBe(409);
      expect(refused.body.code).toBe('DEPOSIT_NEEDS_CASHIER');
      expect(await paymentRows(arrived.visitId)).toHaveLength(0);
      expect(await depositStatus(arrived.depositId)).toBe('paid');

      const walkIn = await openSeat('T2');
      await placeBeer(walkIn);
      const walkInGuest = await startGuest(app, await seatQr('T2'));
      expect((await guestPay(walkInGuest)).status).toBe(201);
    });

    it('shows the guest only part 2, and blocks close and a second checkout with the whole attempt', async () => {
      const { arrived, parts, attemptId } = await heldCheckout('T1');
      const guest = await startGuest(app, await seatQr(arrived.seatLabel));
      const view = await asGuest(app, 'get', '/payment', guest).expect(200);
      expect(view.body.data.pending).toMatchObject({
        id: parts[1],
        amount: '1850.00',
        qrPayload: promptPayPayload('0812345678', 'mobile', '1850.00'),
      });

      const closed = await asStaff('post', `/visits/${arrived.visitId}/close`);
      expect(closed.status).toBe(409);
      expect(closed.body.code).toBe('PAYMENT_IN_FLIGHT');
      expect(closed.body.data.details.attemptId).toBe(attemptId);
      expect(closed.body.data.details.parts.map((part: { id: string }) => part.id)).toEqual(parts);

      const again = await checkout(arrived.visitId, { method: 'promptpay', mode: 'merge' });
      expect(again.status).toBe(409);
      expect(again.body.code).toBe('PAYMENT_IN_FLIGHT');
      expect(again.body.data.details.parts).toHaveLength(2);
    });
  });

  describe('AC 10: races', () => {
    it('lets one of two checkouts on a deposit visit win (3×)', async () => {
      for (const label of ['T1', 'T2', 'T3']) {
        const arrived = await arrivedWithDeposit('600.00', 'cash', label);
        await priceAt(await placeBeer(arrived.visitId), '450.00');
        const responses = await Promise.all([
          checkout(arrived.visitId, refundBody('150.00')),
          checkout(arrived.visitId, refundBody('150.00')),
        ]);
        expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
        expect(responses.find((response) => response.status === 409)?.body.code).toBe('NOTHING_TO_PAY');
        expect(await refundRows(arrived.visitId)).toHaveLength(1);
        expect(await appliedAudits(arrived.depositId)).toHaveLength(1);
        expect(await depositStatus(arrived.depositId)).toBe('applied');
      }
    });

    it('never mixes the pair when slip verify races a staff cancel on part 2 (3×)', async () => {
      for (const [index, label] of ['T1', 'T2', 'T3'].entries()) {
        const { arrived, parts } = await heldCheckout(label);
        verifier().next = verified('1850.00', 'matched', `RACE-${index}`);
        await Promise.all([
          asStaff('post', `/payments/${parts[1]}/verify-slip`).send({ payload: `QR-RACE-${index}` }),
          asStaff('post', `/payments/${parts[1]}/cancel`),
        ]);
        await expectPairSettled(arrived);
      }
    });

    it('never mixes the pair when mark-paid races expiry on part 2 (3×)', async () => {
      for (const label of ['T1', 'T2', 'T3']) {
        const { arrived, parts } = await heldCheckout(label);
        await makeDue(parts[1]);
        await Promise.all([
          app.get(PaymentService).expire(parts[1]),
          asOwner('post', `/payments/${parts[1]}/mark-paid`).send({ via: 'manual', reason: 'direct_transfer' }),
        ]);
        await expectPairSettled(arrived);
      }
    });

    it('refuses a part 1 cancel racing expiry of part 2; both end expired (3×)', async () => {
      for (const label of ['T1', 'T2', 'T3']) {
        const { arrived, parts } = await heldCheckout(label);
        await makeDue(parts[1]);
        const [cancel] = await Promise.all([
          asStaff('post', `/payments/${parts[0]}/cancel`),
          app.get(PaymentService).expire(parts[1]),
        ]);
        expect(cancel.status).toBe(409);
        await expectPairReleased(arrived, 'expired');
      }
    });
  });

  describe('AC 11: the deposit counts once in today and the summary', () => {
    it('counts the applied part once in the cash total; the deposit row and refund add nothing', async () => {
      const arrived = await arrivedWithDeposit('600.00', 'cash', 'T1');
      await priceAt(await placeBeer(arrived.visitId), '450.00');
      await checkout(arrived.visitId, refundBody('150.00')).expect(201);

      const today = await asOwner('get', '/payments/today').expect(200);
      expect(today.body.data.summary).toMatchObject({
        totalRevenue: '450.00',
        cashTotal: '450.00',
        promptpayTotal: '0.00',
        completedCount: 1,
      });
      const date = today.body.data.businessDate as string;
      const summary = await asOwner('get', `/reports/summary?from=${date}&to=${date}`).expect(200);
      expect(summary.body.data).toMatchObject({
        revenue: '450.00',
        payments: { cash: { amount: '450.00', count: 1 } },
      });
      const completed: Array<{ method: string; total: string }> = await dataSource.query(
        `SELECT method, SUM(amount)::text AS total FROM payment WHERE status = 'completed' GROUP BY method`,
      );
      expect(completed).toEqual([{ method: 'cash', total: '450.00' }]);
    });
  });

  describe('AC 15: idempotent replay', () => {
    it('replays the same key and body without a second refund or audit row; refuses a changed note', async () => {
      const arrived = await arrivedWithDeposit('600.00', 'cash', 'T1');
      await priceAt(await placeBeer(arrived.visitId), '450.00');
      const key = randomUUID();
      const first = await checkout(arrived.visitId, refundBody('150.00'), key).expect(201);
      const second = await checkout(arrived.visitId, refundBody('150.00'), key).expect(201);
      expect(second.body.data.attemptId).toBe(first.body.data.attemptId);
      expect(await refundRows(arrived.visitId)).toHaveLength(1);
      expect(await appliedAudits(arrived.depositId)).toHaveLength(1);

      const changed = await checkout(
        arrived.visitId,
        { method: 'cash', mode: 'merge', refund: { method: 'cash', note: 'อื่น', amount: '150.00' } },
        key,
      );
      expect(changed.status).toBe(409);
      expect(changed.body.code).toBe('IDEMPOTENCY_KEY_REUSED');
    });
  });

  describe('AC 16: accepted risk — a deposit still pending at checkout', () => {
    it('charges the full bill and leaves the deposit open to a later record', async () => {
      const arrived = await arrivedWithDeposit('600.00', null, 'T1');
      await priceAt(await placeBeer(arrived.visitId), '450.00');
      const created = await checkout(arrived.visitId, { method: 'cash', mode: 'merge' }).expect(201);
      expect(created.body.data.parts).toHaveLength(1);
      expect(created.body.data.parts[0]).toMatchObject({ amount: '450.00', status: 'completed' });
      const [row] = await paymentRows(arrived.visitId);
      expect(row?.reservation_payment_id).toBeNull();
      expect(await depositStatus(arrived.depositId)).toBe('pending');

      const recorded = await asStaff('post', `/reservations/${arrived.reservationId}/deposit/record`)
        .send({ method: 'cash' })
        .expect(200);
      expect(recorded.body.data.status).toBe('paid');
    });
  });

  // ---- shared expectations ----

  async function expectPairCompleted(arrived: Arrived, depositVia: string): Promise<void> {
    const rows = await paymentRows(arrived.visitId);
    expect(rows.map((row) => row.status)).toEqual(['completed', 'completed']);
    expect(rows[0]).toMatchObject({ confirmed_via: depositVia, reservation_payment_id: arrived.depositId });
    expect(rows[0]?.paid_at).not.toBeNull();
    expect(await depositStatus(arrived.depositId)).toBe('applied');
    expect(await appliedAudits(arrived.depositId)).toEqual([
      { status: { from: 'paid', to: 'applied' }, paymentId: { from: null, to: rows[0]?.id } },
    ]);
    expect((await visitDetail(arrived.visitId)).bill).toMatchObject({ remaining: '0.00', locked: false });
  }

  async function expectPairReleased(arrived: Arrived, reason: string): Promise<void> {
    const rows = await paymentRows(arrived.visitId);
    expect(rows.map((row) => [row.status, row.status_reason])).toEqual([
      ['cancelled', reason],
      ['cancelled', reason],
    ]);
    expect(await depositStatus(arrived.depositId)).toBe('paid');
    expect((await visitDetail(arrived.visitId)).bill).toMatchObject({ remaining: '2450.00', locked: false });
  }

  async function expectPairSettled(arrived: Arrived): Promise<void> {
    const rows = await paymentRows(arrived.visitId);
    const statuses = rows.map((row) => row.status);
    const deposit = await depositStatus(arrived.depositId);
    if (statuses[1] === 'completed') {
      expect(statuses).toEqual(['completed', 'completed']);
      expect(deposit).toBe('applied');
      return;
    }
    expect(statuses).toEqual(['cancelled', 'cancelled']);
    expect(deposit).toBe('paid');
  }

  async function expectHeldAgain(arrived: Arrived, previousAttemptId: string): Promise<void> {
    const again = await checkout(arrived.visitId, { method: 'promptpay', mode: 'merge' }).expect(201);
    expect(again.body.data.attemptId).not.toBe(previousAttemptId);
    expect(again.body.data.parts.map((part: { amount: string; status: string }) => [part.amount, part.status])).toEqual([
      ['600.00', 'pending'],
      ['1850.00', 'pending'],
    ]);
    const held = await dataSource.query(
      `SELECT reservation_payment_id FROM payment WHERE attempt_id = $1 ORDER BY part_no`,
      [again.body.data.attemptId],
    );
    expect(held).toEqual([{ reservation_payment_id: arrived.depositId }, { reservation_payment_id: null }]);
  }

  // ---- fixtures ----

  async function heldCheckout(label: string): Promise<{ arrived: Arrived; parts: string[]; attemptId: string }> {
    const arrived = await arrivedWithDeposit('600.00', 'promptpay', label);
    await priceAt(await placeBeer(arrived.visitId), '2450.00');
    const created = await checkout(arrived.visitId, { method: 'promptpay', mode: 'merge' }).expect(201);
    const parts = (created.body.data.parts as Array<{ id: string }>).map((part) => part.id);
    expect(parts).toHaveLength(2);
    return { arrived, parts, attemptId: created.body.data.attemptId as string };
  }

  /** `method` null leaves the deposit pending. */
  async function arrivedWithDeposit(amount: string, method: DepositMethod | null, label: string): Promise<Arrived> {
    dayCounter += 1;
    const reservationId = await requestSeats(dayCounter);
    await asStaff('post', `/reservations/${reservationId}/confirm`)
      .send({ tableSeatIds: [await seatId(label)], releaseAt: null, depositAmount: amount })
      .expect(200);
    if (method) {
      await asStaff('post', `/reservations/${reservationId}/deposit/record`).send({ method }).expect(200);
    }
    const arrived = await asStaff('post', `/reservations/${reservationId}/arrive`)
      .send({ tableSeatId: await seatId(label) })
      .expect(200);
    const deposits: Array<{ id: string }> = await dataSource.query(
      `SELECT id FROM reservation_payment WHERE reservation_id = $1 AND kind = 'deposit'`,
      [reservationId],
    );
    const depositId = deposits[0]?.id;
    if (!depositId) throw new Error('deposit row missing');
    return { reservationId, visitId: arrived.body.data.visitId as string, depositId, seatLabel: label };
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
        turnstileToken: TOKEN,
        scope: 'seats',
        startsAt: local(day, '20:00'),
        headcount: 4,
        note: null,
      })
      .expect(201);
    return response.body.data.id as string;
  }

  async function openSeat(label: string): Promise<string> {
    const response = await asStaff('post', '/visits').send({ tableSeatId: await seatId(label) }).expect(201);
    return response.body.data.visit.id as string;
  }

  async function placeBeer(visitId: string): Promise<string> {
    const variants: Array<{ id: string }> = await dataSource.query(
      `SELECT v.id FROM menu_item_variant v
       JOIN menu_item i ON i.id = v.menu_item_id
       WHERE i.name = 'ช้างดราฟต์' AND v.name = 'ปกติ'`,
    );
    const response = await asStaff('post', `/visits/${visitId}/orders`)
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

  function refundBody(amount: string): Body {
    return { method: 'cash', mode: 'merge', refund: { method: 'cash', note: 'ทอนเงินสด', amount } };
  }

  function checkout(visitId: string, body: Body, key?: string): request.Test {
    const call = asStaff('post', `/visits/${visitId}/payments`);
    if (key) call.set('Idempotency-Key', key);
    return call.send(body);
  }

  function guestPay(cookie: string): request.Test {
    return asGuest(app, 'post', '/payments', cookie).set('Idempotency-Key', randomUUID()).send({});
  }

  async function makeDue(paymentId: string): Promise<void> {
    await dataSource.query(`UPDATE payment SET expires_at = now() - interval '1 second' WHERE id = $1`, [paymentId]);
    const job = await queue().getJob(paymentId);
    await job?.remove();
  }

  async function expireNow(paymentId: string): Promise<void> {
    await makeDue(paymentId);
    await app.get(PaymentService).expire(paymentId);
  }

  async function visitDetail(visitId: string): Promise<{ deposit: unknown; bill: Record<string, unknown> }> {
    const response = await asStaff('get', `/visits/${visitId}`).expect(200);
    return response.body.data;
  }

  async function paymentRows(visitId: string): Promise<PaymentRow[]> {
    return await dataSource.query(
      `SELECT id, part_no, amount::text, method::text, status::text, confirmed_via::text, status_reason, paid_at,
              reservation_payment_id, slip_trans_ref, qr_payload, expires_at, attempt_id
         FROM payment WHERE visit_id = $1 ORDER BY created_at, part_no`,
      [visitId],
    );
  }

  async function refundRows(visitId: string): Promise<Array<Record<string, unknown>>> {
    return await dataSource.query(
      `SELECT r.payment_id, r.amount::text AS amount, r.method, r.note, r.created_by
         FROM payment_refund r JOIN payment p ON p.id = r.payment_id
        WHERE p.visit_id = $1`,
      [visitId],
    );
  }

  async function depositStatus(depositId: string): Promise<string | undefined> {
    const rows: Array<{ status: string }> = await dataSource.query(
      `SELECT status FROM reservation_payment WHERE id = $1`,
      [depositId],
    );
    return rows[0]?.status;
  }

  async function appliedAudits(depositId: string): Promise<Array<Record<string, unknown>>> {
    const rows: Array<{ changed_fields: Record<string, unknown> }> = await dataSource.query(
      `SELECT changed_fields FROM audit_log
        WHERE entity = 'reservation_payment' AND entity_id = $1 AND action = 'UPDATE'
          AND changed_fields -> 'status' ->> 'to' = 'applied'
        ORDER BY changed_at, id`,
      [depositId],
    );
    return rows.map((row) => row.changed_fields);
  }

  async function jobCount(paymentId: string): Promise<number> {
    return app.get(RedisService).client.exists(`bull:${PAYMENT_EXPIRY_QUEUE}:${paymentId}`);
  }

  async function seatId(label: string): Promise<string> {
    const rows: Array<{ id: string }> = await dataSource.query(`SELECT id FROM table_seat WHERE label = $1`, [label]);
    const id = rows[0]?.id;
    if (!id) throw new Error(`${label} missing`);
    return id;
  }

  async function seatQr(label: string): Promise<string> {
    const rows: Array<{ qr_token: string }> = await dataSource.query(
      `SELECT qr_token FROM table_seat WHERE label = $1`,
      [label],
    );
    const qr = rows[0]?.qr_token;
    if (!qr) throw new Error(`${label} qr missing`);
    return qr;
  }

  function queue(): Queue {
    return app.get<Queue>(getQueueToken(PAYMENT_EXPIRY_QUEUE));
  }

  function verifier(): ScriptedSlipVerifier {
    return app.get(SlipVerifier) as ScriptedSlipVerifier;
  }

  function as(token: string, method: Method, path: string): request.Test {
    return request(app.getHttpServer())[method](`/api${path}`).set({ Authorization: `Bearer ${token}` });
  }

  function asOwner(method: Method, path: string): request.Test {
    return as(ownerToken, method, path);
  }

  function asStaff(method: Method, path: string): request.Test {
    return as(staffToken, method, path);
  }
});
