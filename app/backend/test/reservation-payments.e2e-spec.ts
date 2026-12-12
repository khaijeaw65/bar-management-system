import './set-auth-env.js';
import { Injectable, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/bootstrap/configure-app.js';
import { seedMenu } from '../src/cli/seed-menu-catalog.js';
import { seedVenue } from '../src/cli/seed-venue.js';
import { ITurnstileVerifier } from '../src/modules/events/domain/ports/turnstile-verifier.port.js';
import { promptPayPayload } from '../src/modules/payment/application/promptpay-payload.js';
import {
  SlipVerifier,
  type SlipVerifyResult,
} from '../src/modules/payment/domain/ports/slip-verifier.port.js';
import { RedisService } from '../src/providers/redis/redis.service.js';
import { clearStaffAndVenue, insertStaff, staffSession } from './staff-session.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const BANGKOK_OFFSET_MS = 7 * HOUR_MS;
const TOKEN = 'XXXX.DUMMY.TOKEN.XXXX';
const REQUEST_ROUTE = '/api/public/reservation-requests';
const UNKNOWN = '00000000-0000-4000-8000-000000000099';

type Body = Record<string, unknown>;
type Method = 'get' | 'post';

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
  transRef = 'DEP-1',
): SlipVerifyResult {
  return { kind: 'verified', transRef, amount, receiverMatch };
}

function bangkokDay(days: number): string {
  return new Date(Date.now() + BANGKOK_OFFSET_MS + days * DAY_MS).toISOString().slice(0, 10);
}

function local(days: number, hhmm: string): string {
  return new Date(`${bangkokDay(days)}T${hhmm}:00+07:00`).toISOString();
}

describe('Reservation deposits and whole-bar fees (e2e, BRIEF-105 AC 1-12)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let ownerId: string;
  let ownerToken: string;
  let staffToken: string;
  let requestCounter = 0;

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
    await clearStaffAndVenue(dataSource);
    await app.get(RedisService).client.flushdb();
    ownerId = await insertStaff(dataSource, 'Owner', 'เจ้าของ');
    ownerToken = (await staffSession(app, ownerId)).accessToken;
    staffToken = (await staffSession(app, await insertStaff(dataSource, 'Staff', 'พนักงาน'))).accessToken;
    await seedVenue(dataSource);
    await seedMenu(dataSource);
    await dataSource.query(`UPDATE venue SET promptpay_id = '0812345678', promptpay_id_type = 'mobile'`);
    const slips = verifier();
    slips.calls = 0;
    slips.queue = [];
    slips.next = { kind: 'unavailable' };
  });

  it('AC 1: deposit QR returns the deterministic EMVCo payload, stores it, and rebuilds when PromptPay changes', async () => {
    const id = await bookedSeatWithDeposit(3, '600.00');
    const expected = promptPayPayload('0812345678', 'mobile', '600.00');

    const first = await asStaff('post', `/reservations/${id}/deposit/qr`).expect(200);
    expect(first.body.data).toEqual({ qrPayload: expected, amount: '600.00', kind: 'deposit' });

    const second = await asStaff('post', `/reservations/${id}/deposit/qr`).expect(200);
    expect(second.body.data).toEqual({ qrPayload: expected, amount: '600.00', kind: 'deposit' });

    const rows = await paymentRowsOf(id, 'deposit');
    expect(rows).toHaveLength(1);
    expect(rows[0]?.qr_payload).toBe(expected);

    await dataSource.query(`UPDATE venue SET promptpay_id = '0899999999'`);
    const rotated = promptPayPayload('0899999999', 'mobile', '600.00');
    const third = await asStaff('post', `/reservations/${id}/deposit/qr`).expect(200);
    expect(third.body.data).toEqual({ qrPayload: rotated, amount: '600.00', kind: 'deposit' });
    expect((await paymentRowsOf(id, 'deposit'))[0]?.qr_payload).toBe(rotated);
  });

  it('AC 2: deposit QR refuses missing PromptPay, no deposit row, paid deposit, and cancelled booking', async () => {
    const noDeposit = await bookedSeatWithDeposit(3, '0.00');
    const paidBooking = await bookedSeatWithDeposit(4, '600.00');
    await asStaff('post', `/reservations/${paidBooking}/deposit/record`).send({ method: 'cash' }).expect(200);
    const cancelledBooking = await bookedSeatWithDeposit(5, '600.00');
    await asStaff('post', `/reservations/${cancelledBooking}/cancel`).expect(200);
    const openBooking = await bookedSeatWithDeposit(6, '600.00');

    const missingRow = await asStaff('post', `/reservations/${noDeposit}/deposit/qr`);
    expect(missingRow.status).toBe(404);
    expect(missingRow.body.code).toBe('NOT_FOUND');

    const unknownBooking = await asStaff('post', `/reservations/${UNKNOWN}/deposit/qr`);
    expect(unknownBooking.status).toBe(404);
    expect(unknownBooking.body.code).toBe('NOT_FOUND');

    const alreadyPaid = await asStaff('post', `/reservations/${paidBooking}/deposit/qr`);
    expect(alreadyPaid.status).toBe(409);
    expect(alreadyPaid.body.code).toBe('INVALID_STATE_TRANSITION');

    const cancelled = await asStaff('post', `/reservations/${cancelledBooking}/deposit/qr`);
    expect(cancelled.status).toBe(409);
    expect(cancelled.body.code).toBe('RESERVATION_NOT_OPEN');
    expect(cancelled.body.data).toEqual({ reason: 'not_pending' });

    await dataSource.query(`UPDATE venue SET promptpay_id = NULL`);
    const noPromptPay = await asStaff('post', `/reservations/${openBooking}/deposit/qr`);
    expect(noPromptPay.status).toBe(409);
    expect(noPromptPay.body.code).toBe('PROMPTPAY_NOT_SET');
  });

  it('AC 3: verified deposit slip marks paid, writes used_slip and audit row, and allows overpay', async () => {
    const exactId = await bookedSeatWithDeposit(3, '600.00');
    const exactRowId = await paymentIdOf(exactId, 'deposit');
    verifier().next = verified('600.00', 'matched', 'DEP-1');

    const exact = await asStaff('post', `/reservations/${exactId}/deposit/slip`)
      .send({ payload: 'QR-DEP-1' })
      .expect(200);
    expect(exact.body.data).toMatchObject({
      id: exactRowId,
      kind: 'deposit',
      amount: '600.00',
      method: 'promptpay',
      status: 'paid',
      confirmedVia: 'slip_verify',
      resolvedNote: null,
    });
    expect(typeof exact.body.data.paidAt).toBe('string');

    const stored = (await paymentRowsOf(exactId, 'deposit'))[0];
    expect(stored).toMatchObject({
      status: 'paid',
      confirmed_via: 'slip_verify',
      slip_trans_ref: 'DEP-1',
    });
    expect(stored?.paid_at).not.toBeNull();
    expect(await usedSlipsFor('DEP-1')).toEqual([
      { slip_trans_ref: 'DEP-1', owner_type: 'reservation_payment', owner_id: exactRowId },
    ]);
    const exactAudit = await auditRowsFor(exactRowId, 'UPDATE');
    expect(exactAudit).toHaveLength(1);
    expect(exactAudit[0]?.changed_fields).toMatchObject({
      status: { from: 'pending', to: 'paid' },
      transRef: { from: null, to: 'DEP-1' },
      slipAmount: { from: null, to: '600.00' },
    });

    const overId = await bookedSeatWithDeposit(4, '600.00');
    const overRowId = await paymentIdOf(overId, 'deposit');
    verifier().next = verified('1000.00', 'matched', 'DEP-OVER');
    const over = await asStaff('post', `/reservations/${overId}/deposit/slip`)
      .send({ payload: 'QR-DEP-OVER' })
      .expect(200);
    expect(over.body.data).toMatchObject({ status: 'paid', confirmedVia: 'slip_verify' });
    const overAudit = await auditRowsFor(overRowId, 'UPDATE');
    expect(overAudit).toHaveLength(1);
    expect(overAudit[0]?.changed_fields).toMatchObject({
      slipAmount: { from: null, to: '1000.00' },
    });
  });

  it('AC 4: a slip that already paid a bill is rejected on a deposit with a REJECT audit row and unchanged used_slip', async () => {
    const billId = await pendingBill('T1', '90.00');
    verifier().next = verified('90.00', 'matched', 'DEP-BILL');
    await asStaff('post', `/payments/${billId}/verify-slip`).send({ payload: 'QR-BILL' }).expect(200);

    const reservationId = await bookedSeatWithDeposit(3, '600.00');
    const depositId = await paymentIdOf(reservationId, 'deposit');
    verifier().next = verified('600.00', 'matched', 'DEP-BILL');

    const reused = await asStaff('post', `/reservations/${reservationId}/deposit/slip`).send({
      payload: 'QR-DEP-BILL',
    });
    expect(reused.status).toBe(409);
    expect(reused.body.code).toBe('SLIP_ALREADY_USED');
    expect((await paymentRowsOf(reservationId, 'deposit'))[0]?.status).toBe('pending');
    expect(await usedSlipsFor('DEP-BILL')).toEqual([
      { slip_trans_ref: 'DEP-BILL', owner_type: 'payment', owner_id: billId },
    ]);
    const rejects = await auditRowsFor(depositId, 'REJECT');
    expect(rejects).toHaveLength(1);
    expect(rejects[0]?.changed_fields).toEqual({
      reason: { from: null, to: 'SLIP_ALREADY_USED' },
      transRef: { from: null, to: 'DEP-BILL' },
      amount: { from: null, to: '600.00' },
    });
  });

  it('AC 5: slip verification failures keep deposit pending and write no used_slip rows', async () => {
    const reservationId = await bookedSeatWithDeposit(3, '600.00');
    const depositId = await paymentIdOf(reservationId, 'deposit');
    const cases: Array<{ next: SlipVerifyResult; status: number; code: string }> = [
      { next: verified('600.00', 'not_matched', 'DEP-WRONG'), status: 422, code: 'SLIP_WRONG_RECEIVER' },
      { next: verified('600.00', 'unknown', 'DEP-UNCLEAR'), status: 422, code: 'SLIP_RECEIVER_UNCLEAR' },
      { next: verified('500.00', 'matched', 'DEP-SHORT'), status: 422, code: 'SLIP_AMOUNT_SHORT' },
      { next: { kind: 'invalid' }, status: 422, code: 'SLIP_INVALID' },
      { next: { kind: 'pending' }, status: 409, code: 'SLIP_PENDING' },
      { next: { kind: 'unavailable' }, status: 503, code: 'SLIP_SERVICE_UNAVAILABLE' },
    ];

    for (const item of cases) {
      verifier().next = item.next;
      const response = await asStaff('post', `/reservations/${reservationId}/deposit/slip`).send({
        payload: `QR-${item.code}`,
      });
      expect(response.status).toBe(item.status);
      expect(response.body.code).toBe(item.code);
      expect((await paymentRowsOf(reservationId, 'deposit'))[0]?.status).toBe('pending');
    }

    for (const ref of ['DEP-WRONG', 'DEP-UNCLEAR', 'DEP-SHORT']) {
      expect(await usedSlipsFor(ref)).toHaveLength(0);
    }
    expect(await auditRowsFor(depositId, 'REJECT')).toHaveLength(6);
  });

  it('AC 6: concurrent slip, cross-feature bill/deposit, slip/record, double-record, two-ref, and double-refund races', async () => {
    for (let round = 1; round <= 3; round += 1) {
      const left = await bookedSeatWithDeposit(2 + round * 2, '600.00');
      const right = await bookedSeatWithDeposit(3 + round * 2, '600.00');
      const ref = `DEP-RACE-${round}`;
      verifier().next = verified('600.00', 'matched', ref);
      const [a, b] = await Promise.all([
        asStaff('post', `/reservations/${left}/deposit/slip`).send({ payload: `QR-${ref}-A` }),
        asStaff('post', `/reservations/${right}/deposit/slip`).send({ payload: `QR-${ref}-B` }),
      ]);
      expect([a.status, b.status].sort()).toEqual([200, 409]);
      expect([a, b].find((r) => r.status === 409)?.body.code).toBe('SLIP_ALREADY_USED');
      expect(await usedSlipsFor(ref)).toHaveLength(1);
      const statuses = [
        (await paymentRowsOf(left, 'deposit'))[0]?.status,
        (await paymentRowsOf(right, 'deposit'))[0]?.status,
      ].sort();
      expect(statuses).toEqual(['paid', 'pending']);
    }

    const billId = await pendingBill('T2', '600.00');
    const depositRes = await bookedSeatWithDeposit(12, '600.00');
    verifier().next = verified('600.00', 'matched', 'DEP-CROSS');
    const [billRes, depRes] = await Promise.all([
      asStaff('post', `/payments/${billId}/verify-slip`).send({ payload: 'QR-CROSS-1' }),
      asStaff('post', `/reservations/${depositRes}/deposit/slip`).send({ payload: 'QR-CROSS-2' }),
    ]);
    expect([billRes.status, depRes.status].sort()).toEqual([200, 409]);
    expect([billRes, depRes].find((r) => r.status === 409)?.body.code).toBe('SLIP_ALREADY_USED');
    expect(await usedSlipsFor('DEP-CROSS')).toHaveLength(1);

    const slipVsRecordId = await bookedSeatWithDeposit(13, '600.00');
    const slipVsRecordRowId = await paymentIdOf(slipVsRecordId, 'deposit');
    verifier().next = verified('600.00', 'matched', 'DEP-R');
    const [slipResp, recResp] = await Promise.all([
      asStaff('post', `/reservations/${slipVsRecordId}/deposit/slip`).send({ payload: 'QR-DEP-R' }),
      asStaff('post', `/reservations/${slipVsRecordId}/deposit/record`).send({ method: 'cash' }),
    ]);
    expect([slipResp.status, recResp.status].sort()).toEqual([200, 409]);
    expect([slipResp, recResp].find((r) => r.status === 409)?.body.code).toBe('INVALID_STATE_TRANSITION');
    if (recResp.status === 200) {
      expect(await usedSlipsFor('DEP-R')).toHaveLength(0);
      expect(await auditRowsFor(slipVsRecordRowId, 'REJECT')).toHaveLength(1);
    } else {
      expect(await usedSlipsFor('DEP-R')).toHaveLength(1);
    }

    const doubleRecordId = await bookedSeatWithDeposit(14, '600.00');
    await asStaff('post', `/reservations/${doubleRecordId}/deposit/record`).send({ method: 'cash' }).expect(200);
    const secondRecord = await asStaff('post', `/reservations/${doubleRecordId}/deposit/record`).send({
      method: 'cash',
    });
    expect(secondRecord.status).toBe(409);
    expect(secondRecord.body.code).toBe('INVALID_STATE_TRANSITION');

    const twoRefsId = await bookedSeatWithDeposit(15, '600.00');
    const twoRefsRowId = await paymentIdOf(twoRefsId, 'deposit');
    verifier().queue = [
      verified('600.00', 'matched', 'DEP-TWO-A'),
      verified('600.00', 'matched', 'DEP-TWO-B'),
    ];
    const [refA, refB] = await Promise.all([
      asStaff('post', `/reservations/${twoRefsId}/deposit/slip`).send({ payload: 'QR-TWO-A' }),
      asStaff('post', `/reservations/${twoRefsId}/deposit/slip`).send({ payload: 'QR-TWO-B' }),
    ]);
    expect([refA.status, refB.status].sort()).toEqual([200, 409]);
    expect([refA, refB].find((r) => r.status === 409)?.body.code).toBe('INVALID_STATE_TRANSITION');
    const twoRefLedger = (await usedSlipsFor('DEP-TWO-A')).length + (await usedSlipsFor('DEP-TWO-B')).length;
    expect(twoRefLedger).toBe(1);
    const loserRejects = await auditRowsFor(twoRefsRowId, 'REJECT');
    expect(loserRejects).toHaveLength(1);
    expect(loserRejects[0]?.changed_fields).toMatchObject({
      reason: { from: null, to: 'INVALID_STATE_TRANSITION' },
    });

    const doubleRefundId = await bookedSeatWithDeposit(16, '600.00');
    await asStaff('post', `/reservations/${doubleRefundId}/deposit/record`).send({ method: 'cash' }).expect(200);
    await asStaff('post', `/reservations/${doubleRefundId}/cancel`).expect(200);
    const [refundA, refundB] = await Promise.all([
      asOwner('post', `/reservations/${doubleRefundId}/deposit/refund`).send({
        method: 'transfer',
        note: 'คืนรอบแรก',
      }),
      asOwner('post', `/reservations/${doubleRefundId}/deposit/refund`).send({
        method: 'transfer',
        note: 'คืนซ้ำ',
      }),
    ]);
    expect([refundA.status, refundB.status].sort()).toEqual([200, 409]);
    expect([refundA, refundB].find((r) => r.status === 409)?.body.code).toBe('INVALID_STATE_TRANSITION');
  });

  it('AC 7: hand record sets cash/manual, writes no used_slip, and audits status, method and optional note', async () => {
    const cashId = await bookedSeatWithDeposit(3, '600.00');
    const cashRowId = await paymentIdOf(cashId, 'deposit');
    const cash = await asStaff('post', `/reservations/${cashId}/deposit/record`)
      .send({ method: 'cash', note: 'จ่ายหน้าร้าน' })
      .expect(200);
    expect(cash.body.data).toMatchObject({
      id: cashRowId,
      kind: 'deposit',
      amount: '600.00',
      method: 'cash',
      status: 'paid',
      confirmedVia: 'cash',
      resolvedNote: null,
    });
    expect(typeof cash.body.data.paidAt).toBe('string');
    expect(await usedSlipCount()).toBe(0);
    const cashAudit = await auditRowsFor(cashRowId, 'UPDATE');
    expect(cashAudit).toHaveLength(1);
    expect(cashAudit[0]?.changed_fields).toEqual({
      status: { from: 'pending', to: 'paid' },
      method: { from: 'promptpay', to: 'cash' },
      note: { from: null, to: 'จ่ายหน้าร้าน' },
    });

    const manualId = await bookedSeatWithDeposit(4, '600.00');
    const manualRowId = await paymentIdOf(manualId, 'deposit');
    const manual = await asStaff('post', `/reservations/${manualId}/deposit/record`)
      .send({ method: 'promptpay' })
      .expect(200);
    expect(manual.body.data).toMatchObject({
      id: manualRowId,
      method: 'promptpay',
      status: 'paid',
      confirmedVia: 'manual',
    });
    expect(await usedSlipCount()).toBe(0);
    const manualAudit = await auditRowsFor(manualRowId, 'UPDATE');
    expect(manualAudit).toHaveLength(1);
    expect(manualAudit[0]?.changed_fields).toEqual({
      status: { from: 'pending', to: 'paid' },
      method: { from: 'promptpay', to: 'promptpay' },
    });
    expect('note' in (manualAudit[0]?.changed_fields ?? {})).toBe(false);
  });

  it('AC 8: whole-bar fee routes are owner-only while staff may still take the whole bar deposit', async () => {
    const first = await bookedWholeBar(5, '5000.00', '3000.00');
    const firstFeeId = await paymentIdOf(first, 'fee');
    const expectedFeeQr = promptPayPayload('0812345678', 'mobile', '5000.00');

    const feeQr = await asOwner('post', `/reservations/${first}/fee/qr`).expect(200);
    expect(feeQr.body.data).toEqual({ qrPayload: expectedFeeQr, amount: '5000.00', kind: 'fee' });

    verifier().next = verified('5000.00', 'matched', 'FEE-1');
    const feeSlip = await asOwner('post', `/reservations/${first}/fee/slip`)
      .send({ payload: 'QR-FEE-1' })
      .expect(200);
    expect(feeSlip.body.data).toMatchObject({
      id: firstFeeId,
      kind: 'fee',
      amount: '5000.00',
      method: 'promptpay',
      status: 'paid',
      confirmedVia: 'slip_verify',
    });
    expect(await usedSlipsFor('FEE-1')).toEqual([
      { slip_trans_ref: 'FEE-1', owner_type: 'reservation_payment', owner_id: firstFeeId },
    ]);

    const second = await bookedWholeBar(7, '5000.00', '0.00');
    const staffFeeQr = await asStaff('post', `/reservations/${second}/fee/qr`);
    expect(staffFeeQr.status).toBe(403);
    expect(staffFeeQr.body.code).toBe('FORBIDDEN');

    const staffFeeSlip = await asStaff('post', `/reservations/${second}/fee/slip`).send({ payload: 'QR-DENY' });
    expect(staffFeeSlip.status).toBe(403);
    expect(staffFeeSlip.body.code).toBe('FORBIDDEN');

    const staffFeeRecord = await asStaff('post', `/reservations/${second}/fee/record`).send({ method: 'cash' });
    expect(staffFeeRecord.status).toBe(403);
    expect(staffFeeRecord.body.code).toBe('FORBIDDEN');

    const feeRecord = await asOwner('post', `/reservations/${second}/fee/record`)
      .send({ method: 'cash', note: 'จ่ายค่าเหมาหน้าร้าน' })
      .expect(200);
    expect(feeRecord.body.data).toMatchObject({
      kind: 'fee',
      amount: '5000.00',
      method: 'cash',
      status: 'paid',
      confirmedVia: 'cash',
    });

    const staffDepQr = await asStaff('post', `/reservations/${first}/deposit/qr`).expect(200);
    expect(staffDepQr.body.data).toEqual({
      qrPayload: promptPayPayload('0812345678', 'mobile', '3000.00'),
      amount: '3000.00',
      kind: 'deposit',
    });
    const staffDepRecord = await asStaff('post', `/reservations/${first}/deposit/record`)
      .send({ method: 'cash' })
      .expect(200);
    expect(staffDepRecord.body.data).toMatchObject({ kind: 'deposit', status: 'paid', confirmedVia: 'cash' });
  });

  it('AC 9: owner refunds or forfeits paid deposits and fees on cancelled bookings without altering method', async () => {
    const refundedBooking = await bookedSeatWithDeposit(3, '600.00');
    const refundedRowId = await paymentIdOf(refundedBooking, 'deposit');
    await asStaff('post', `/reservations/${refundedBooking}/deposit/record`)
      .send({ method: 'promptpay' })
      .expect(200);
    await asStaff('post', `/reservations/${refundedBooking}/cancel`).expect(200);

    const refunded = await asOwner('post', `/reservations/${refundedBooking}/deposit/refund`)
      .send({ method: 'transfer', note: 'คืนผ่านโอน' })
      .expect(200);
    expect(refunded.body.data).toMatchObject({
      id: refundedRowId,
      kind: 'deposit',
      method: 'promptpay',
      status: 'refunded',
      resolvedNote: 'คืนผ่านโอน',
    });
    const refundedStored = (await paymentRowsOf(refundedBooking, 'deposit'))[0];
    expect(refundedStored).toMatchObject({
      status: 'refunded',
      method: 'promptpay',
      resolved_by: ownerId,
      resolved_note: 'คืนผ่านโอน',
    });
    const refundAudits = await auditRowsFor(refundedRowId, 'UPDATE');
    expect(refundAudits[refundAudits.length - 1]?.changed_fields).toEqual({
      status: { from: 'paid', to: 'refunded' },
      note: { from: null, to: 'คืนผ่านโอน' },
      refundMethod: { from: null, to: 'transfer' },
    });

    const forfeitedBooking = await bookedSeatWithDeposit(4, '600.00');
    const forfeitedRowId = await paymentIdOf(forfeitedBooking, 'deposit');
    await asStaff('post', `/reservations/${forfeitedBooking}/deposit/record`)
      .send({ method: 'cash' })
      .expect(200);
    await asStaff('post', `/reservations/${forfeitedBooking}/cancel`).expect(200);

    const forfeited = await asOwner('post', `/reservations/${forfeitedBooking}/deposit/forfeit`)
      .send({ note: 'ไม่มา' })
      .expect(200);
    expect(forfeited.body.data).toMatchObject({
      id: forfeitedRowId,
      kind: 'deposit',
      method: 'cash',
      status: 'forfeited',
      resolvedNote: 'ไม่มา',
    });
    const forfeitedStored = (await paymentRowsOf(forfeitedBooking, 'deposit'))[0];
    expect(forfeitedStored).toMatchObject({
      status: 'forfeited',
      method: 'cash',
      resolved_by: ownerId,
      resolved_note: 'ไม่มา',
    });
    const forfeitAudits = await auditRowsFor(forfeitedRowId, 'UPDATE');
    expect(forfeitAudits[forfeitAudits.length - 1]?.changed_fields).toEqual({
      status: { from: 'paid', to: 'forfeited' },
      note: { from: null, to: 'ไม่มา' },
    });

    const wholeBarRefund = await bookedWholeBar(6, '5000.00', '0.00');
    const feeRefundRowId = await paymentIdOf(wholeBarRefund, 'fee');
    await asOwner('post', `/reservations/${wholeBarRefund}/fee/record`).send({ method: 'promptpay' }).expect(200);
    await asOwner('post', `/reservations/whole-bar/${wholeBarRefund}/cancel`).expect(200);

    const feeRefunded = await asOwner('post', `/reservations/${wholeBarRefund}/fee/refund`)
      .send({ method: 'cash', note: 'คืนเงินสด' })
      .expect(200);
    expect(feeRefunded.body.data).toMatchObject({
      id: feeRefundRowId,
      kind: 'fee',
      method: 'promptpay',
      status: 'refunded',
      resolvedNote: 'คืนเงินสด',
    });
    expect((await paymentRowsOf(wholeBarRefund, 'fee'))[0]).toMatchObject({
      status: 'refunded',
      method: 'promptpay',
      resolved_by: ownerId,
      resolved_note: 'คืนเงินสด',
    });

    const wholeBarForfeit = await bookedWholeBar(8, '5000.00', '0.00');
    await asOwner('post', `/reservations/${wholeBarForfeit}/fee/record`).send({ method: 'promptpay' }).expect(200);
    await asOwner('post', `/reservations/whole-bar/${wholeBarForfeit}/cancel`).expect(200);
    const feeForfeited = await asOwner('post', `/reservations/${wholeBarForfeit}/fee/forfeit`)
      .send({ note: 'ยกเลิกกะทันหัน' })
      .expect(200);
    expect(feeForfeited.body.data).toMatchObject({
      kind: 'fee',
      method: 'promptpay',
      status: 'forfeited',
      resolvedNote: 'ยกเลิกกะทันหัน',
    });
  });

  it('AC 10: refund and forfeit refuse booked rows, pending payments, already-resolved rows, and Staff callers', async () => {
    const bookedPaid = await bookedSeatWithDeposit(3, '600.00');
    await asStaff('post', `/reservations/${bookedPaid}/deposit/record`).send({ method: 'cash' }).expect(200);

    const bookedRefund = await asOwner('post', `/reservations/${bookedPaid}/deposit/refund`).send({
      method: 'cash',
      note: 'ยังไม่ได้ยกเลิก',
    });
    expect(bookedRefund.status).toBe(409);
    expect(bookedRefund.body.code).toBe('RESERVATION_NOT_OPEN');
    expect(bookedRefund.body.data).toEqual({ reason: 'not_pending' });

    const bookedForfeit = await asOwner('post', `/reservations/${bookedPaid}/deposit/forfeit`).send({ note: 'x' });
    expect(bookedForfeit.status).toBe(409);
    expect(bookedForfeit.body.code).toBe('RESERVATION_NOT_OPEN');
    expect(bookedForfeit.body.data).toEqual({ reason: 'not_pending' });

    const cancelledPending = await bookedSeatWithDeposit(4, '600.00');
    await asStaff('post', `/reservations/${cancelledPending}/cancel`).expect(200);
    const pendingRefund = await asOwner('post', `/reservations/${cancelledPending}/deposit/refund`).send({
      method: 'cash',
      note: 'ยังไม่จ่าย',
    });
    expect(pendingRefund.status).toBe(409);
    expect(pendingRefund.body.code).toBe('INVALID_STATE_TRANSITION');

    const pendingForfeit = await asOwner('post', `/reservations/${cancelledPending}/deposit/forfeit`).send({});
    expect(pendingForfeit.status).toBe(409);
    expect(pendingForfeit.body.code).toBe('INVALID_STATE_TRANSITION');

    const resolved = await bookedSeatWithDeposit(5, '600.00');
    await asStaff('post', `/reservations/${resolved}/deposit/record`).send({ method: 'cash' }).expect(200);
    await asStaff('post', `/reservations/${resolved}/cancel`).expect(200);
    await asOwner('post', `/reservations/${resolved}/deposit/refund`)
      .send({ method: 'cash', note: 'คืนแล้ว' })
      .expect(200);

    const twiceRefund = await asOwner('post', `/reservations/${resolved}/deposit/refund`).send({
      method: 'cash',
      note: 'คืนอีก',
    });
    expect(twiceRefund.status).toBe(409);
    expect(twiceRefund.body.code).toBe('INVALID_STATE_TRANSITION');

    const twiceForfeit = await asOwner('post', `/reservations/${resolved}/deposit/forfeit`).send({});
    expect(twiceForfeit.status).toBe(409);
    expect(twiceForfeit.body.code).toBe('INVALID_STATE_TRANSITION');

    const staffRefund = await asStaff('post', `/reservations/${resolved}/deposit/refund`).send({
      method: 'cash',
      note: 'x',
    });
    expect(staffRefund.status).toBe(403);
    expect(staffRefund.body.code).toBe('FORBIDDEN');

    const staffForfeit = await asStaff('post', `/reservations/${resolved}/deposit/forfeit`).send({});
    expect(staffForfeit.status).toBe(403);
    expect(staffForfeit.body.code).toBe('FORBIDDEN');

    const staffFeeRefund = await asStaff('post', `/reservations/${resolved}/fee/refund`).send({
      method: 'cash',
      note: 'x',
    });
    expect(staffFeeRefund.status).toBe(403);
    expect(staffFeeRefund.body.code).toBe('FORBIDDEN');

    const staffFeeForfeit = await asStaff('post', `/reservations/${resolved}/fee/forfeit`).send({});
    expect(staffFeeForfeit.status).toBe(403);
    expect(staffFeeForfeit.body.code).toBe('FORBIDDEN');
  });

  it('AC 11: GET /api/reservations carries depositStatus, depositAmount, feeStatus and feeAmount', async () => {
    const withDeposit = await bookedSeatWithDeposit(3, '600.00');
    const wholeBar = await bookedWholeBar(5, '5000.00', '3000.00');
    const plain = await createStaffBooking(7);

    const listed = await asStaff(
      'get',
      `/reservations?from=${encodeURIComponent(local(2, '12:00'))}&to=${encodeURIComponent(local(9, '12:00'))}`,
    ).expect(200);
    const byId = new Map((listed.body.data as Body[]).map((row) => [row.id, row]));

    expect(byId.get(withDeposit)).toMatchObject({
      depositStatus: 'pending',
      depositAmount: '600.00',
      feeStatus: null,
      feeAmount: null,
    });
    expect(byId.get(wholeBar)).toMatchObject({
      depositStatus: 'pending',
      depositAmount: '3000.00',
      feeStatus: 'pending',
      feeAmount: '5000.00',
    });
    expect(byId.get(plain)).toMatchObject({
      depositStatus: null,
      depositAmount: null,
      feeStatus: null,
      feeAmount: null,
    });
  });

  it('AC 12: arrived bookings accept slip or record on a pending deposit; cancelled or declined bookings return not_pending', async () => {
    const arrivedForSlip = await bookedSeatWithDeposit(3, '600.00', 'T1');
    await asStaff('post', `/reservations/${arrivedForSlip}/arrive`)
      .send({ tableSeatId: await seatId('T1') })
      .expect(200);
    verifier().next = verified('600.00', 'matched', 'DEP-ARR');
    const arrivedSlip = await asStaff('post', `/reservations/${arrivedForSlip}/deposit/slip`)
      .send({ payload: 'QR-DEP-ARR' })
      .expect(200);
    expect(arrivedSlip.body.data).toMatchObject({ status: 'paid', confirmedVia: 'slip_verify' });

    const arrivedForRecord = await bookedSeatWithDeposit(4, '600.00', 'T2');
    await asStaff('post', `/reservations/${arrivedForRecord}/arrive`)
      .send({ tableSeatId: await seatId('T2') })
      .expect(200);
    const arrivedRecord = await asStaff('post', `/reservations/${arrivedForRecord}/deposit/record`)
      .send({ method: 'cash' })
      .expect(200);
    expect(arrivedRecord.body.data).toMatchObject({ status: 'paid', confirmedVia: 'cash' });

    const cancelled = await bookedSeatWithDeposit(5, '600.00', 'T3');
    await asStaff('post', `/reservations/${cancelled}/cancel`).expect(200);
    verifier().next = verified('600.00', 'matched', 'DEP-CANCEL');
    const cancelSlip = await asStaff('post', `/reservations/${cancelled}/deposit/slip`).send({
      payload: 'QR-CANCEL',
    });
    expect(cancelSlip.status).toBe(409);
    expect(cancelSlip.body.code).toBe('RESERVATION_NOT_OPEN');
    expect(cancelSlip.body.data).toEqual({ reason: 'not_pending' });

    const cancelRecord = await asStaff('post', `/reservations/${cancelled}/deposit/record`).send({ method: 'cash' });
    expect(cancelRecord.status).toBe(409);
    expect(cancelRecord.body.code).toBe('RESERVATION_NOT_OPEN');
    expect(cancelRecord.body.data).toEqual({ reason: 'not_pending' });

    const declined = await requestSeats(6);
    await asStaff('post', `/reservations/${declined}/decline`).expect(200);
    const declinedSlip = await asStaff('post', `/reservations/${declined}/deposit/slip`).send({
      payload: 'QR-DECLINED',
    });
    expect(declinedSlip.status).toBe(409);
    expect(declinedSlip.body.code).toBe('RESERVATION_NOT_OPEN');
    expect(declinedSlip.body.data).toEqual({ reason: 'not_pending' });

    const declinedRecord = await asStaff('post', `/reservations/${declined}/deposit/record`).send({ method: 'cash' });
    expect(declinedRecord.status).toBe(409);
    expect(declinedRecord.body.code).toBe('RESERVATION_NOT_OPEN');
    expect(declinedRecord.body.data).toEqual({ reason: 'not_pending' });
  });

  function verifier(): ScriptedSlipVerifier {
    return app.get(SlipVerifier);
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

  async function requestSeats(day: number): Promise<string> {
    return await postRequest({ scope: 'seats', startsAt: local(day, '20:00'), headcount: 6, note: null });
  }

  async function requestWholeBar(day: number): Promise<string> {
    return await postRequest({
      scope: 'whole_bar',
      startsAt: local(day, '19:00'),
      endsAt: local(day + 1, '02:00'),
      headcount: 40,
      note: null,
    });
  }

  async function postRequest(fields: Body): Promise<string> {
    requestCounter += 1;
    const response = await request(app.getHttpServer())
      .post(REQUEST_ROUTE)
      .set('X-Forwarded-For', `198.51.100.${requestCounter}`)
      .send({
        guestName: 'ทดสอบ',
        guestPhone: `08000000${String(requestCounter).padStart(2, '0')}`,
        consent: true,
        turnstileToken: TOKEN,
        ...fields,
      })
      .expect(201);
    return response.body.data.id as string;
  }

  async function bookedSeatWithDeposit(day: number, depositAmount: string, label = 'T1'): Promise<string> {
    const id = await requestSeats(day);
    await asStaff('post', `/reservations/${id}/confirm`)
      .send({ tableSeatIds: [await seatId(label)], releaseAt: null, depositAmount })
      .expect(200);
    return id;
  }

  async function bookedWholeBar(day: number, feeAmount: string, depositAmount: string): Promise<string> {
    const id = await requestWholeBar(day);
    await asOwner('post', `/reservations/whole-bar/${id}/confirm`)
      .send({ feeAmount, depositAmount })
      .expect(200);
    return id;
  }

  async function createStaffBooking(day: number, label = 'T2'): Promise<string> {
    const response = await asStaff('post', '/reservations')
      .send({
        tableSeatIds: [await seatId(label)],
        startsAt: local(day, '20:00'),
        releaseAt: null,
        guestName: 'คุณเอ',
        guestPhone: '081-234-5678',
        headcount: 4,
        note: null,
      })
      .expect(201);
    return response.body.data.id as string;
  }

  async function pendingBill(label: string, amount: string): Promise<string> {
    const visit = await asStaff('post', '/visits')
      .send({ tableSeatId: await seatId(label) })
      .expect(201);
    const visitId = visit.body.data.visit.id as string;
    const variants: Array<{ id: string }> = await dataSource.query(
      `SELECT v.id FROM menu_item_variant v
       JOIN menu_item i ON i.id = v.menu_item_id
       WHERE i.name = 'ช้างดราฟต์' AND v.name = 'ปกติ'`,
    );
    const order = await asStaff('post', `/visits/${visitId}/orders`)
      .send({ items: [{ variantId: variants[0]?.id, quantity: 1 }] })
      .expect(201);
    await dataSource.query(
      `UPDATE order_item SET unit_price_snapshot = $2
       WHERE ticket_id IN (SELECT id FROM order_ticket WHERE order_id = $1)`,
      [order.body.data.id, amount],
    );
    const payment = await asStaff('post', `/visits/${visitId}/payments`)
      .send({ method: 'promptpay', mode: 'merge' })
      .expect(201);
    return payment.body.data.parts[0].id as string;
  }

  async function seatId(label: string): Promise<string> {
    const rows: Array<{ id: string }> = await dataSource.query(`SELECT id FROM table_seat WHERE label = $1`, [label]);
    const id = rows[0]?.id;
    if (!id) throw new Error(`${label} missing`);
    return id;
  }

  async function paymentRowsOf(
    reservationId: string,
    kind: 'deposit' | 'fee',
  ): Promise<
    Array<{
      id: string;
      status: string;
      method: string;
      confirmed_via: string | null;
      slip_trans_ref: string | null;
      qr_payload: string | null;
      paid_at: string | null;
      resolved_by: string | null;
      resolved_note: string | null;
    }>
  > {
    return await dataSource.query(
      `SELECT id, status, method, confirmed_via, slip_trans_ref, qr_payload, paid_at, resolved_by, resolved_note
         FROM reservation_payment
        WHERE reservation_id = $1 AND kind = $2`,
      [reservationId, kind],
    );
  }

  async function paymentIdOf(reservationId: string, kind: 'deposit' | 'fee'): Promise<string> {
    const rows = await paymentRowsOf(reservationId, kind);
    const id = rows[0]?.id;
    if (!id) throw new Error(`${kind} row missing for ${reservationId}`);
    return id;
  }

  async function usedSlipsFor(
    ref: string,
  ): Promise<Array<{ slip_trans_ref: string; owner_type: string; owner_id: string }>> {
    return await dataSource.query(
      `SELECT slip_trans_ref, owner_type, owner_id FROM used_slip WHERE slip_trans_ref = $1`,
      [ref],
    );
  }

  async function usedSlipCount(): Promise<number> {
    const rows: Array<{ count: string }> = await dataSource.query(`SELECT count(*) FROM used_slip`);
    return Number(rows[0]?.count);
  }

  async function auditRowsFor(
    entityId: string,
    action: 'UPDATE' | 'REJECT',
  ): Promise<Array<{ action: string; changed_fields: Record<string, unknown> }>> {
    return await dataSource.query(
      `SELECT action, changed_fields FROM audit_log
        WHERE entity = 'reservation_payment' AND entity_id = $1 AND action = $2::audit_action
        ORDER BY changed_at, id`,
      [entityId, action],
    );
  }
});
