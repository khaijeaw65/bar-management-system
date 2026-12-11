import { describe, expect, it } from 'vitest';
import { ApiErrorDataSchema } from './api-error.js';
import {
  ConfirmSeatRequestSchema,
  ConfirmWholeBarSchema,
  ForfeitReservationPaymentSchema,
  RecordReservationPaymentSchema,
  RefundReservationPaymentSchema,
  ReservationArriveSchema,
  ReservationExtendSchema,
  ReservationListQuerySchema,
  ReservationPaymentQrSchema,
  ReservationPaymentViewSchema,
  ReservationRequestReceiptSchema,
  ReservationRequestWriteSchema,
  ReservationSchema,
  ReservationSeatsWriteSchema,
  WholeBarWriteSchema,
} from './reservations.js';

const SEAT = '11111111-1111-4111-8111-111111111111';
const OTHER_SEAT = '22222222-2222-4222-8222-222222222222';
const STARTS = '2027-01-15T20:00:00+07:00';

const seats = {
  tableSeatIds: [SEAT],
  startsAt: STARTS,
  releaseAt: '2027-01-15T21:00:00+07:00',
  guestName: '  คุณเอ ',
  guestPhone: '081-234-5678',
  headcount: 4,
  note: null,
};

const wholeBar = {
  startsAt: '2027-01-15T19:00:00+07:00',
  endsAt: '2027-01-16T02:00:00+07:00',
  guestName: 'งานวันเกิด',
  guestPhone: null,
  headcount: 30,
  note: null,
};

describe('ReservationSeatsWriteSchema', () => {
  it('takes a full form and trims the name', () => {
    expect(ReservationSeatsWriteSchema.parse(seats).guestName).toBe('คุณเอ');
    expect(ReservationSeatsWriteSchema.safeParse({ ...seats, releaseAt: null, guestPhone: null }).success).toBe(true);
    expect(ReservationSeatsWriteSchema.safeParse({ ...seats, tableSeatIds: [SEAT, OTHER_SEAT] }).success).toBe(true);
  });

  it('refuses bad seats, windows, headcounts, phones and extra keys', () => {
    const bad = [
      { ...seats, tableSeatIds: [] },
      { ...seats, tableSeatIds: [SEAT, SEAT] },
      { ...seats, tableSeatIds: Array.from({ length: 21 }, () => crypto.randomUUID()) },
      { ...seats, releaseAt: STARTS },
      { ...seats, releaseAt: '2027-01-16T09:00:01+07:00' },
      { ...seats, headcount: 0 },
      { ...seats, headcount: 501 },
      { ...seats, guestPhone: 'abc' },
      { ...seats, guestPhone: '       ' },
      { ...seats, guestName: ' ' },
      { ...seats, note: 'x'.repeat(1001) },
      { ...seats, endsAt: STARTS },
    ];
    for (const body of bad) expect(ReservationSeatsWriteSchema.safeParse(body).success).toBe(false);
    const { guestPhone: _guestPhone, ...withoutPhone } = seats;
    expect(ReservationSeatsWriteSchema.safeParse(withoutPhone).success).toBe(false);
  });

  it('allows a release exactly 12 hours after the start', () => {
    expect(ReservationSeatsWriteSchema.safeParse({ ...seats, releaseAt: '2027-01-16T08:00:00+07:00' }).success).toBe(true);
  });
});

const guestRequest = {
  scope: 'seats',
  startsAt: STARTS,
  guestName: ' ทดสอบ ',
  guestPhone: '0800000001',
  headcount: 4,
  note: null,
  consent: true,
  turnstileToken: 'XXXX.DUMMY.TOKEN.XXXX',
};

describe('ReservationRequestWriteSchema', () => {
  it('takes a seat request and a whole-bar request with its end', () => {
    expect(ReservationRequestWriteSchema.parse(guestRequest).guestName).toBe('ทดสอบ');
    const wholeBarRequest = { ...guestRequest, scope: 'whole_bar', endsAt: '2027-01-16T02:00:00+07:00' };
    expect(ReservationRequestWriteSchema.safeParse(wholeBarRequest).success).toBe(true);
  });

  it('refuses a missing consent or phone, bad values, an end on seats and no end on a whole bar', () => {
    const { consent: _consent, ...noConsent } = guestRequest;
    const { guestPhone: _phone, ...noPhone } = guestRequest;
    const bad: unknown[] = [
      noConsent,
      noPhone,
      { ...guestRequest, consent: false },
      { ...guestRequest, guestPhone: null },
      { ...guestRequest, guestPhone: 'abc' },
      { ...guestRequest, headcount: 0 },
      { ...guestRequest, turnstileToken: '' },
      { ...guestRequest, turnstileToken: 'x'.repeat(2049) },
      { ...guestRequest, endsAt: '2027-01-15T23:00:00+07:00' },
      { ...guestRequest, scope: 'whole_bar' },
      { ...guestRequest, scope: 'whole_bar', endsAt: STARTS },
      { ...guestRequest, scope: 'whole_bar', endsAt: '2027-01-16T20:00:01+07:00' },
      { ...guestRequest, tableSeatIds: [SEAT] },
    ];
    for (const body of bad) expect(ReservationRequestWriteSchema.safeParse(body).success).toBe(false);
  });

  it('describes the receipt as id, status, scope and time', () => {
    const receipt = { id: SEAT, status: 'requested', scope: 'seats', startsAt: '2027-01-15T13:00:00.000Z' };
    expect(ReservationRequestReceiptSchema.parse(receipt)).toEqual(receipt);
  });
});

describe('WholeBarWriteSchema', () => {
  it('takes up to 24 hours after a later start, nothing else', () => {
    expect(WholeBarWriteSchema.safeParse(wholeBar).success).toBe(true);
    expect(WholeBarWriteSchema.safeParse({ ...wholeBar, endsAt: wholeBar.startsAt }).success).toBe(false);
    expect(WholeBarWriteSchema.safeParse({ ...wholeBar, endsAt: '2027-01-16T19:00:01+07:00' }).success).toBe(false);
    expect(WholeBarWriteSchema.safeParse({ ...wholeBar, tableSeatIds: [SEAT] }).success).toBe(false);
    expect(WholeBarWriteSchema.safeParse({ ...wholeBar, releaseAt: null }).success).toBe(false);
  });
});

describe('ReservationExtendSchema / ReservationArriveSchema', () => {
  it('takes 15, 30 or 60 minutes and a seat uuid', () => {
    for (const minutes of [15, 30, 60]) expect(ReservationExtendSchema.safeParse({ minutes }).success).toBe(true);
    expect(ReservationExtendSchema.safeParse({ minutes: 45 }).success).toBe(false);
    expect(ReservationArriveSchema.safeParse({ tableSeatId: SEAT }).success).toBe(true);
    expect(ReservationArriveSchema.safeParse({ tableSeatId: 'T1' }).success).toBe(false);
  });
});

describe('ReservationListQuerySchema', () => {
  it('takes a forward range of at most 31 days', () => {
    expect(ReservationListQuerySchema.safeParse({ from: '2027-01-01T00:00:00Z', to: '2027-02-01T00:00:00Z' }).success).toBe(true);
    expect(ReservationListQuerySchema.safeParse({ from: '2027-01-01T00:00:00Z', to: '2027-02-01T00:00:01Z' }).success).toBe(false);
    expect(ReservationListQuerySchema.safeParse({ from: '2027-01-02T00:00:00Z', to: '2027-01-01T00:00:00Z' }).success).toBe(false);
    expect(ReservationListQuerySchema.safeParse({ from: 'bad', to: '2027-01-01T00:00:00Z' }).success).toBe(false);
  });
});

describe('RESERVATION_CONFLICT error data', () => {
  it('is part of ApiErrorDataSchema', () => {
    const overlapping = [{ id: SEAT, guestName: 'คุณเอ', startsAt: '2027-01-15T13:00:00.000Z', seats: ['T1'] }];
    expect(ApiErrorDataSchema.safeParse({ overlapping }).success).toBe(true);
    expect(ApiErrorDataSchema.safeParse({ overlapping: [] }).success).toBe(true);
    expect(ApiErrorDataSchema.safeParse({ overlapping: [{ id: SEAT }] }).success).toBe(false);
  });
});

describe('ConfirmSeatRequestSchema', () => {
  const confirm = { tableSeatIds: [SEAT], releaseAt: '2027-01-15T21:00:00+07:00', depositAmount: '600.00' };

  it('takes seats, a release or null, and a 2-decimal deposit', () => {
    expect(ConfirmSeatRequestSchema.safeParse(confirm).success).toBe(true);
    expect(ConfirmSeatRequestSchema.safeParse({ ...confirm, releaseAt: null, depositAmount: '0.00' }).success).toBe(true);
  });

  it('refuses a missing key, a bad deposit, no or repeated seats and extra keys', () => {
    const { releaseAt: _releaseAt, ...withoutRelease } = confirm;
    const bad = [
      withoutRelease,
      { ...confirm, depositAmount: '600' },
      { ...confirm, depositAmount: 600 },
      { ...confirm, depositAmount: '-1.00' },
      { ...confirm, tableSeatIds: [] },
      { ...confirm, tableSeatIds: [SEAT, SEAT] },
      { ...confirm, note: 'x' },
    ];
    for (const body of bad) expect(ConfirmSeatRequestSchema.safeParse(body).success).toBe(false);
  });
});

describe('ConfirmWholeBarSchema', () => {
  it('needs both amounts as 2-decimal strings and nothing else', () => {
    expect(ConfirmWholeBarSchema.safeParse({ feeAmount: '5000.00', depositAmount: '0.00' }).success).toBe(true);
    for (const body of [
      { feeAmount: '5000.00' },
      { depositAmount: '3000.00' },
      { feeAmount: '5000', depositAmount: '3000.00' },
      { feeAmount: '5000.00', depositAmount: '3000.00', extra: true },
    ]) {
      expect(ConfirmWholeBarSchema.safeParse(body).success).toBe(false);
    }
  });
});

describe('Reservation payment schemas (E⑥, BRIEF-105)', () => {
  it('validates record, refund, forfeit bodies and view/QR outputs', () => {
    expect(RecordReservationPaymentSchema.parse({ method: 'cash', note: ' จ่ายหน้าร้าน ' })).toEqual({
      method: 'cash',
      note: 'จ่ายหน้าร้าน',
    });
    expect(RecordReservationPaymentSchema.safeParse({ method: 'promptpay' }).success).toBe(true);
    expect(RecordReservationPaymentSchema.safeParse({ method: 'transfer' }).success).toBe(false);
    expect(RecordReservationPaymentSchema.safeParse({ method: 'cash', note: 'x'.repeat(501) }).success).toBe(false);
    expect(RecordReservationPaymentSchema.safeParse({ method: 'cash', extra: true }).success).toBe(false);

    expect(RefundReservationPaymentSchema.parse({ method: 'transfer', note: ' คืนผ่านโอน ' })).toEqual({
      method: 'transfer',
      note: 'คืนผ่านโอน',
    });
    expect(RefundReservationPaymentSchema.safeParse({ method: 'cash', note: 'คืนเงินสด' }).success).toBe(true);
    expect(RefundReservationPaymentSchema.safeParse({ method: 'promptpay', note: 'x' }).success).toBe(false);
    expect(RefundReservationPaymentSchema.safeParse({ method: 'transfer', note: '   ' }).success).toBe(false);
    expect(RefundReservationPaymentSchema.safeParse({ method: 'transfer', note: 'x'.repeat(501) }).success).toBe(false);

    expect(ForfeitReservationPaymentSchema.safeParse({}).success).toBe(true);
    expect(ForfeitReservationPaymentSchema.parse({ note: ' ไม่มา ' })).toEqual({ note: 'ไม่มา' });
    expect(ForfeitReservationPaymentSchema.safeParse({ note: 'x'.repeat(501) }).success).toBe(false);
    expect(ForfeitReservationPaymentSchema.safeParse({ method: 'cash' }).success).toBe(false);

    expect(
      ReservationPaymentQrSchema.safeParse({ qrPayload: '000201', amount: '600.00', kind: 'deposit' }).success,
    ).toBe(true);
    expect(
      ReservationPaymentViewSchema.safeParse({
        id: SEAT,
        kind: 'fee',
        amount: '5000.00',
        method: 'promptpay',
        status: 'paid',
        confirmedVia: 'slip_verify',
        paidAt: '2027-01-15T13:00:00.000Z',
        resolvedNote: null,
      }).success,
    ).toBe(true);

    expect(
      ReservationSchema.safeParse({
        id: SEAT,
        scope: 'whole_bar',
        source: 'guest',
        status: 'booked',
        startsAt: '2027-01-15T12:00:00.000Z',
        releaseAt: null,
        endsAt: '2027-01-15T19:00:00.000Z',
        guestName: 'คุณเอ',
        guestPhone: null,
        headcount: 30,
        note: null,
        seats: [],
        visitId: null,
        depositStatus: 'pending',
        depositAmount: '3000.00',
        feeStatus: 'pending',
        feeAmount: '5000.00',
        createdAt: '2027-01-14T12:00:00.000Z',
        updatedAt: '2027-01-14T12:00:00.000Z',
      }).success,
    ).toBe(true);
  });
});
