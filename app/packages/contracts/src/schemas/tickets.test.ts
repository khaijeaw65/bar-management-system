import { ApiErrorDataSchema } from './api-error.js';
import { ErrorCodeSchema } from './errors.js';
import {
  CreateTicketHoldSchema,
  HoldLimitDataSchema,
  PublicETicketSchema,
  SoldOutDataSchema,
  TicketCheckInResultSchema,
  TicketCheckInSchema,
  TicketCodeSchema,
  TicketDoorSummaryQuerySchema,
  TicketDoorSummarySchema,
  TicketHoldSchema,
  TicketPurchaseSchema,
  TicketReportSchema,
  TicketSearchListSchema,
  TicketSearchQuerySchema,
  TicketSlipSchema,
  TicketUsedDataSchema,
  TicketWrongEventDataSchema,
} from './tickets.js';
import { VerifySlipSchema } from './payments.js';

const EVENT_ID = '33333333-3333-4333-8333-333333333333';
const HOLD_ID = '44444444-4444-4444-8444-444444444444';
const AT = '2027-01-15T13:14:00.000Z';

describe('Ticketing error codes (BRIEF-140 P-3)', () => {
  it.each([
    'SOLD_OUT',
    'HOLD_LIMIT',
    'HOLD_EXPIRED_SOLD_OUT',
    'TICKET_USED',
    'TICKET_WRONG_EVENT',
    'TICKET_NOT_FOUND',
    'SLIP_AMOUNT_MISMATCH',
  ])('parses %s', (code) => {
    expect(ErrorCodeSchema.parse(code)).toBe(code);
  });
});

describe('TicketCodeSchema', () => {
  it('trims and upper-cases a typed code', () => {
    expect(TicketCodeSchema.parse(' ab7k2m ')).toBe('AB7K2M');
  });

  it.each([
    ['I or O', 'ABCDIO'],
    ['0 or 1', 'ABC0D1'],
    ['five symbols', 'ABCDE'],
    ['seven symbols', 'ABCDEFG'],
  ])('refuses %s', (_label, code) => {
    const result = TicketCodeSchema.safeParse(code);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe('รหัสตั๋วต้องมี 6 ตัว');
  });
});

describe('CreateTicketHoldSchema', () => {
  const HOLD = { buyerName: ' แนน ', buyerPhone: '081-234-5678', qty: 2, consent: true, turnstileToken: 'tok' };

  it('accepts a hold and trims the name', () => {
    expect(CreateTicketHoldSchema.parse(HOLD).buyerName).toBe('แนน');
  });

  it.each([
    ['blank name', { ...HOLD, buyerName: '  ' }, 'กรุณากรอกชื่อ'],
    ['bad phone', { ...HOLD, buyerPhone: 'abc' }, 'เบอร์โทรไม่ถูกต้อง'],
    ['qty 0', { ...HOLD, qty: 0 }, undefined],
    ['qty 51', { ...HOLD, qty: 51 }, undefined],
    ['no consent', { ...HOLD, consent: false }, undefined],
    ['empty token', { ...HOLD, turnstileToken: '' }, undefined],
    ['unknown key', { ...HOLD, eventId: EVENT_ID }, undefined],
  ])('refuses %s', (_label, body, message) => {
    const result = CreateTicketHoldSchema.safeParse(body);
    expect(result.success).toBe(false);
    if (message) expect(result.error?.issues[0]?.message).toBe(message);
  });
});

describe('Hold, purchase and e-ticket bodies', () => {
  it('parses a hold with money strings and a status', () => {
    const hold = {
      id: HOLD_ID,
      eventId: EVENT_ID,
      qty: 2,
      unitPrice: '300.00',
      amount: '600.00',
      qrPayload: '000201…',
      expiresAt: AT,
      status: 'held',
    };
    expect(TicketHoldSchema.parse(hold)).toEqual(hold);
    expect(TicketHoldSchema.safeParse({ ...hold, status: 'expired' }).success).toBe(false);
  });

  it('parses the slip purchase and the public e-ticket, which has no phone', () => {
    const tickets = [
      { shortCode: 'AB7K2M', checkedInAt: null },
      { shortCode: 'CD8L3N', checkedInAt: AT },
    ];
    expect(TicketPurchaseSchema.parse({ holdId: HOLD_ID, eTicketToken: 'tkn', tickets }).tickets).toEqual(tickets);
    const eTicket = {
      event: { id: EVENT_ID, title: 'Vinyl Night', startsAt: AT, endsAt: AT, posterUrl: null },
      buyerName: 'แนน',
      tickets,
    };
    expect(PublicETicketSchema.parse(eTicket)).toEqual(eTicket);
    expect(Object.keys(PublicETicketSchema.shape)).not.toContain('buyerPhone');
  });

  it('takes the slip body exactly as VerifySlipSchema', () => {
    expect(TicketSlipSchema).toBe(VerifySlipSchema);
  });
});

describe('Door shapes', () => {
  it('checks in by event and code', () => {
    expect(TicketCheckInSchema.parse({ eventId: EVENT_ID, code: 'ab7k2m' })).toEqual({ eventId: EVENT_ID, code: 'AB7K2M' });
    expect(TicketCheckInSchema.safeParse({ code: 'AB7K2M' }).success).toBe(false);
  });

  it('answers with the position in the purchase and the other unused codes', () => {
    const result = { shortCode: 'AB7K2M', buyerName: 'แนน', position: 1, holdQty: 2, checkedInAt: AT, otherUnused: ['CD8L3N'] };
    expect(TicketCheckInResultSchema.parse(result)).toEqual(result);
  });

  it('searches by event and 2-50 characters, rows with the last 4 phone digits', () => {
    expect(TicketSearchQuerySchema.parse({ eventId: EVENT_ID, q: ' นน ' }).q).toBe('นน');
    expect(TicketSearchQuerySchema.safeParse({ eventId: EVENT_ID, q: 'a' }).success).toBe(false);
    const rows = [{ shortCode: 'AB7K2M', buyerName: 'แนน', phoneLast4: '5678', checkedInAt: null }];
    expect(TicketSearchListSchema.parse(rows)).toEqual(rows);
  });

  it('asks the door summary by event id and answers two counts of 0 or more (DR-068)', () => {
    expect(TicketDoorSummaryQuerySchema.parse({ eventId: EVENT_ID })).toEqual({ eventId: EVENT_ID });
    expect(TicketDoorSummaryQuerySchema.safeParse({ eventId: 'abc' }).success).toBe(false);
    expect(TicketDoorSummarySchema.parse({ sold: 80, checkedIn: 73 })).toEqual({ sold: 80, checkedIn: 73 });
    expect(TicketDoorSummarySchema.safeParse({ sold: -1, checkedIn: 0 }).success).toBe(false);
    expect(TicketDoorSummarySchema.safeParse({ sold: 1.5, checkedIn: 0 }).success).toBe(false);
  });
});

describe('Owner report (BRIEF-143 P-5)', () => {
  const report = {
    eventId: EVENT_ID,
    capacity: 80,
    sold: 80,
    checkedIn: 73,
    notArrived: 7,
    revenue: '22500.00',
    revenueByPrice: [
      { unitPrice: '250.00', qty: 30 },
      { unitPrice: '300.00', qty: 50 },
    ],
    buyers: [{ buyerName: 'คุณบี', phoneLast4: null, qty: 2, paidAt: AT, earlyBird: true, checkedIn: 1 }],
    holds: { total: 43, paid: 32, paidSeats: 80, paidLate: 2, expiredUnpaid: 10, rejectedLate: 1 },
  };

  it('parses the report with money as strings and a purged phone as null', () => {
    expect(TicketReportSchema.parse(report)).toEqual(report);
    expect(TicketReportSchema.parse({ ...report, capacity: null }).capacity).toBeNull();
  });

  it('refuses money as a number and a buyer row without its paid time', () => {
    expect(TicketReportSchema.safeParse({ ...report, revenue: 22500 }).success).toBe(false);
    const buyer = { buyerName: 'คุณบี', phoneLast4: '4421', qty: 2, earlyBird: false, checkedIn: 0 };
    expect(TicketReportSchema.safeParse({ ...report, buyers: [buyer] }).success).toBe(false);
  });

  it('carries no full phone field on a buyer row', () => {
    expect(Object.keys(TicketReportSchema.shape.buyers.element.shape)).not.toContain('buyerPhone');
  });
});

describe('Ticketing error data in ApiErrorDataSchema', () => {
  it.each([
    ['HOLD_LIMIT', HoldLimitDataSchema, { reason: 'per_phone', remaining: 3 }],
    ['SOLD_OUT', SoldOutDataSchema, { available: 0 }],
    ['TICKET_USED', TicketUsedDataSchema, { checkedInAt: AT, checkedInByName: 'แนน' }],
    ['TICKET_WRONG_EVENT', TicketWrongEventDataSchema, { eventTitle: 'Vinyl Night vol.2', startsAt: AT }],
  ])('%s data parses on its own and in the envelope union', (_code, schema, data) => {
    expect(schema.parse(data)).toEqual(data);
    expect(ApiErrorDataSchema.safeParse(data).success).toBe(true);
  });

  it('keeps every TICKET_WRONG_EVENT field through the envelope union', () => {
    const data = { eventTitle: 'Vinyl Night vol.2', startsAt: AT };
    expect(ApiErrorDataSchema.parse(data)).toEqual(data);
    expect(TicketWrongEventDataSchema.safeParse({ eventTitle: 'Vinyl Night vol.2', startsAt: 'tomorrow' }).success).toBe(false);
  });

  it('refuses an unknown hold-limit reason and a negative count', () => {
    expect(HoldLimitDataSchema.safeParse({ reason: 'per_day', remaining: 1 }).success).toBe(false);
    expect(SoldOutDataSchema.safeParse({ available: -1 }).success).toBe(false);
  });
});
