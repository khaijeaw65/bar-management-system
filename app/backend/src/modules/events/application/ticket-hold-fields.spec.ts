import { describe, expect, it } from 'vitest';
import type { IEventRecord } from '../domain/events.types.js';
import type { IOnSaleEvent } from '../domain/tickets.types.js';
import {
  holdAmount,
  holdExpiresAt,
  normalisePhone,
  onSaleEvent,
  phoneSeatsLeft,
  seatsAvailable,
  ticketPhonePurgeAt,
  unitPriceAt,
} from './ticket-hold-fields.js';

const NOW = new Date('2027-01-05T12:00:00.000Z');

const EVENT: IEventRecord = {
  id: 'e1',
  kind: 'ticketed',
  categoryId: null,
  categoryName: null,
  title: 'Vinyl Night',
  posterKey: null,
  description: null,
  startsAt: new Date('2027-01-15T13:00:00.000Z'),
  endsAt: new Date('2027-01-15T18:00:00.000Z'),
  performer: null,
  performerFee: null,
  status: 'published',
  createdAt: NOW,
  updatedAt: NOW,
  ticketPrice: '300.00',
  earlyBirdPrice: '250.00',
  earlyBirdUntil: new Date('2027-01-10T13:00:00.000Z'),
  capacity: 80,
  maxPerOrder: 6,
  maxPerPhone: 10,
};

function onSale(patch: Partial<IOnSaleEvent> = {}): IOnSaleEvent {
  const event = onSaleEvent(EVENT, NOW);
  if (!event) throw new Error('fixture is on sale');
  return { ...event, ...patch };
}

describe('normalisePhone', () => {
  it.each([
    ['081-234-5678', '0812345678'],
    ['+66 81 234 5678', '0812345678'],
    ['66812345678', '0812345678'],
    ['0812345678', '0812345678'],
  ])('%s → %s', (input, expected) => {
    expect(normalisePhone(input)).toBe(expected);
  });
});

describe('onSaleEvent (P-3.1)', () => {
  it('keeps a published ticketed event with price and seats that has not ended', () => {
    expect(onSaleEvent(EVENT, NOW)).toEqual({
      id: 'e1',
      startsAt: EVENT.startsAt,
      endsAt: EVENT.endsAt,
      ticketPrice: '300.00',
      earlyBirdPrice: '250.00',
      earlyBirdUntil: EVENT.earlyBirdUntil,
      capacity: 80,
      maxPerOrder: 6,
      maxPerPhone: 10,
    });
  });

  it.each<[string, Partial<IEventRecord>]>([
    ['draft', { status: 'draft' }],
    ['cancelled', { status: 'cancelled' }],
    ['open', { kind: 'open' }],
    ['private', { kind: 'private' }],
    ['no price', { ticketPrice: null }],
    ['no capacity', { capacity: null }],
    ['ended now', { endsAt: NOW }],
  ])('refuses %s', (_, patch) => {
    expect(onSaleEvent({ ...EVENT, ...patch }, NOW)).toBeNull();
  });
});

describe('unitPriceAt (P-3.6)', () => {
  it('is the early-bird price while its date is ahead', () => {
    expect(unitPriceAt(onSale(), NOW)).toBe('250.00');
  });

  it('is the ticket price once the early bird has ended (the end itself included)', () => {
    expect(unitPriceAt(onSale(), new Date('2027-01-10T13:00:00.000Z'))).toBe('300.00');
  });

  it('is the ticket price without an early bird', () => {
    expect(unitPriceAt(onSale({ earlyBirdPrice: null, earlyBirdUntil: null }), NOW)).toBe('300.00');
  });
});

describe('hold amounts and times', () => {
  it('multiplies in satang', () => {
    expect(holdAmount('300.00', 2)).toBe('600.00');
    expect(holdAmount('0.10', 3)).toBe('0.30');
    expect(holdAmount('249.99', 6)).toBe('1499.94');
  });

  it('expires 15 minutes after now', () => {
    expect(holdExpiresAt(NOW).toISOString()).toBe('2027-01-05T12:15:00.000Z');
  });

  it('purges the phone 30 days after the event starts', () => {
    expect(ticketPhonePurgeAt(EVENT.startsAt).toISOString()).toBe('2027-02-14T13:00:00.000Z');
  });

  it('never reports negative seats', () => {
    expect(phoneSeatsLeft(10, 9)).toBe(1);
    expect(phoneSeatsLeft(10, 12)).toBe(0);
    expect(seatsAvailable(80, 70, 7)).toBe(3);
    expect(seatsAvailable(5, 6, 0)).toBe(0);
  });
});
