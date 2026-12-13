import { describe, expect, it } from 'vitest';
import type { EventWrite } from '@bar/contracts';
import { DomainException } from '../../../common/domain-exception.js';
import type { IEventSaleFields } from '../domain/events.types.js';
import { resolveSaleFields, verifyCapacityCoversSales } from './event-sale-fields.js';

const STARTS_AT = '2027-01-15T13:00:00.000Z';
const EARLY_BIRD_UNTIL = '2027-01-10T13:00:00.000Z';

const FORM: EventWrite = {
  kind: 'ticketed',
  categoryId: null,
  title: 'Vinyl Night',
  posterKey: null,
  description: null,
  startsAt: STARTS_AT,
  endsAt: '2027-01-15T18:00:00.000Z',
  performer: null,
  performerFee: null,
};

const STORED: IEventSaleFields = {
  ticketPrice: '300.00',
  earlyBirdPrice: '250.00',
  earlyBirdUntil: new Date(EARLY_BIRD_UNTIL),
  capacity: 80,
  maxPerOrder: 6,
  maxPerPhone: 10,
};

function refusal(run: () => unknown): { code: string; message: string; status: number } {
  try {
    run();
  } catch (error) {
    if (!(error instanceof DomainException)) throw error;
    return { code: error.code, message: error.message, status: error.getStatus() };
  }
  throw new Error('expected a refusal');
}

describe('resolveSaleFields (BRIEF-140 P-4)', () => {
  it('on create, absent keys mean no price, early bird or seats, and the default caps 6 / 10', () => {
    expect(resolveSaleFields(FORM, null)).toEqual({
      ticketPrice: null,
      earlyBirdPrice: null,
      earlyBirdUntil: null,
      capacity: null,
      maxPerOrder: 6,
      maxPerPhone: 10,
    });
  });

  it('on create, takes every sent value', () => {
    const sale = resolveSaleFields(
      { ...FORM, ticketPrice: '300.00', earlyBirdPrice: '250', earlyBirdUntil: EARLY_BIRD_UNTIL, capacity: 80, maxPerOrder: 4, maxPerPhone: 8 },
      null,
    );
    expect(sale).toEqual({ ...STORED, earlyBirdPrice: '250', maxPerOrder: 4, maxPerPhone: 8 });
  });

  it('on edit, an absent key keeps the stored value and a sent null clears it', () => {
    expect(resolveSaleFields(FORM, STORED)).toEqual(STORED);
    expect(resolveSaleFields({ ...FORM, capacity: null, maxPerPhone: 12 }, STORED)).toEqual({
      ...STORED,
      capacity: null,
      maxPerPhone: 12,
    });
  });

  it('checks the rules on the merged values: one half of the early bird against the stored other half', () => {
    expect(resolveSaleFields({ ...FORM, earlyBirdPrice: '200.00' }, STORED).earlyBirdPrice).toBe('200.00');
    expect(refusal(() => resolveSaleFields({ ...FORM, earlyBirdPrice: null }, STORED)).message).toBe(
      'ใส่ราคา early bird และวันสิ้นสุดให้ครบ',
    );
    expect(refusal(() => resolveSaleFields({ ...FORM, maxPerOrder: 11 }, STORED)).message).toBe(
      'สูงสุดต่อครั้งต้องไม่เกินสูงสุดต่อเบอร์',
    );
  });

  it.each([
    ['early bird price without a date', { ticketPrice: '300.00', earlyBirdPrice: '250.00' }, 'ใส่ราคา early bird และวันสิ้นสุดให้ครบ'],
    ['early bird date without a price', { ticketPrice: '300.00', earlyBirdUntil: EARLY_BIRD_UNTIL }, 'ใส่ราคา early bird และวันสิ้นสุดให้ครบ'],
    [
      'early bird equal to the price',
      { ticketPrice: '300.00', earlyBirdPrice: '300', earlyBirdUntil: EARLY_BIRD_UNTIL },
      'ราคา early bird ต้องน้อยกว่าราคาปกติ',
    ],
    [
      'early bird with no regular price',
      { earlyBirdPrice: '250.00', earlyBirdUntil: EARLY_BIRD_UNTIL },
      'ราคา early bird ต้องน้อยกว่าราคาปกติ',
    ],
    [
      'early bird ending at the start',
      { ticketPrice: '300.00', earlyBirdPrice: '250.00', earlyBirdUntil: STARTS_AT },
      'early bird ต้องจบก่อนวันงาน',
    ],
    ['more per order than per phone', { maxPerOrder: 11, maxPerPhone: 10 }, 'สูงสุดต่อครั้งต้องไม่เกินสูงสุดต่อเบอร์'],
    ['a per-order cap over the default per-phone cap', { maxPerOrder: 11 }, 'สูงสุดต่อครั้งต้องไม่เกินสูงสุดต่อเบอร์'],
  ])('on create, refuses %s with 400 VALIDATION_ERROR', (_label, sale, message) => {
    expect(refusal(() => resolveSaleFields({ ...FORM, ...sale }, null))).toEqual({
      code: 'VALIDATION_ERROR',
      message,
      status: 400,
    });
  });

  it('refuses an open event that carries a price, early bird or seats', () => {
    for (const sale of [{ ticketPrice: '100.00' }, { earlyBirdUntil: EARLY_BIRD_UNTIL }, { capacity: 50 }]) {
      expect(refusal(() => resolveSaleFields({ ...FORM, kind: 'open', ...sale }, STORED)).message).toBe(
        'อีเวนต์เปิดปกติไม่มีการขายตั๋ว',
      );
    }
  });

  it('switching to open drops the stored price, early bird and seats, keeps the caps', () => {
    expect(resolveSaleFields({ ...FORM, kind: 'open', ticketPrice: null }, STORED)).toEqual({
      ticketPrice: null,
      earlyBirdPrice: null,
      earlyBirdUntil: null,
      capacity: null,
      maxPerOrder: 6,
      maxPerPhone: 10,
    });
  });
});

describe('verifyCapacityCoversSales', () => {
  it('allows seats equal to sold + held', () => {
    expect(() => verifyCapacityCoversSales(72, { sold: 68, held: 4 })).not.toThrow();
  });

  it('refuses fewer seats with the counts in the message and the data', () => {
    try {
      verifyCapacityCoversSales(60, { sold: 68, held: 4 });
      throw new Error('expected a refusal');
    } catch (error) {
      if (!(error instanceof DomainException)) throw error;
      expect([error.code, error.getStatus(), error.message]).toEqual([
        'VALIDATION_ERROR',
        400,
        'ต้องไม่น้อยกว่า 72 (ขายแล้ว 68 + ถือที่อยู่ 4)',
      ]);
      expect(error.errorData).toEqual({ field: 'capacity', minimum: 72, sold: 68, held: 4 });
    }
  });
});
