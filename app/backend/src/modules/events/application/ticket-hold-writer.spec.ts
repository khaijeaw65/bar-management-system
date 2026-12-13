import { Clock } from '../../../common/clock.js';
import { DomainException } from '../../../common/domain-exception.js';
import type { IEventRecord, IEventWindow, ITicketCounts } from '../domain/events.types.js';
import type { IEventRepository } from '../domain/ports/event.repository.port.js';
import { IPromptPayQr } from '../domain/ports/promptpay-qr.port.js';
import { IReservationNightLock } from '../domain/ports/reservation-night-lock.port.js';
import type { ITicketHoldRepository } from '../domain/ports/ticket-hold.repository.port.js';
import type { INewTicketHold, ITicketHoldRequest } from '../domain/tickets.types.js';
import { TicketHoldWriter } from './ticket-hold-writer.js';

vi.mock('@nestjs-cls/transactional', () => ({
  Transactional: () => (_target: unknown, _key: string, descriptor: PropertyDescriptor) => descriptor,
}));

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
  earlyBirdPrice: null,
  earlyBirdUntil: null,
  capacity: 80,
  maxPerOrder: 6,
  maxPerPhone: 10,
};

const REQUEST: ITicketHoldRequest = { eventId: 'e1', buyerName: 'บี', buyerPhone: '0812345678', qty: 2 };

class FixedClock extends Clock {
  public now(): Date {
    return NOW;
  }
}

interface IScenario {
  event?: IEventRecord | null;
  wholeBarTaken?: boolean;
  phoneUse?: number;
  counts?: ITicketCounts;
}

interface IHarness {
  writer: TicketHoldWriter;
  steps: string[];
  inserted: INewTicketHold[];
  lockedWindows: IEventWindow[];
}

function harness(scenario: IScenario = {}): IHarness {
  const steps: string[] = [];
  const inserted: INewTicketHold[] = [];
  const lockedWindows: IEventWindow[] = [];
  const events: Pick<IEventRepository, 'lockById' | 'overlapsWholeBarBooking' | 'ticketCounts'> = {
    lockById: async () => {
      steps.push('lock-event');
      return scenario.event === undefined ? EVENT : scenario.event;
    },
    overlapsWholeBarBooking: async () => {
      steps.push('whole-bar');
      return scenario.wholeBarTaken ?? false;
    },
    ticketCounts: async () => {
      steps.push('counts');
      return scenario.counts ?? { sold: 0, held: 0 };
    },
  };
  const holds: Pick<ITicketHoldRepository, 'phoneUse' | 'insert'> = {
    phoneUse: async () => {
      steps.push('phone-use');
      return scenario.phoneUse ?? 0;
    },
    insert: async (hold) => {
      steps.push('insert');
      inserted.push(hold);
      return { id: 'h1', eventId: hold.eventId, qty: hold.qty, unitPrice: hold.unitPrice, amount: hold.amount, qrPayload: hold.qrPayload, expiresAt: hold.expiresAt, status: 'held' };
    },
  };
  class RecordingLock extends IReservationNightLock {
    public async acquire(window: IEventWindow): Promise<void> {
      steps.push('night-lock');
      lockedWindows.push(window);
    }
  }
  class FakeQr extends IPromptPayQr {
    public async payloadFor(amount: string): Promise<string> {
      steps.push(`qr:${amount}`);
      return `qr-${amount}`;
    }
  }
  const writer = new TicketHoldWriter(
    events as IEventRepository,
    new RecordingLock(),
    holds as ITicketHoldRepository,
    new FakeQr(),
    new FixedClock(),
  );
  return { writer, steps, inserted, lockedWindows };
}

async function refusal(run: () => Promise<unknown>): Promise<{ code: string; status: number; data: unknown; message: string }> {
  try {
    await run();
  } catch (error) {
    if (!(error instanceof DomainException)) throw error;
    return { code: error.code, status: error.getStatus(), data: error.errorData, message: error.message };
  }
  throw new Error('expected a refusal');
}

describe('TicketHoldWriter', () => {
  it('locks the event, then the night, checks caps and seats, prices, and stores the hold', async () => {
    const { writer, steps, inserted, lockedWindows } = harness();

    const hold = await writer.insert(REQUEST);

    expect(steps).toEqual(['lock-event', 'night-lock', 'whole-bar', 'phone-use', 'counts', 'qr:600.00', 'insert']);
    expect(lockedWindows).toEqual([expect.objectContaining({ startsAt: EVENT.startsAt, endsAt: EVENT.endsAt })]);
    expect(inserted).toEqual([
      {
        eventId: 'e1',
        buyerName: 'บี',
        buyerPhone: '0812345678',
        consentAt: NOW,
        qty: 2,
        unitPrice: '300.00',
        amount: '600.00',
        qrPayload: 'qr-600.00',
        expiresAt: new Date('2027-01-05T12:15:00.000Z'),
        phonePurgeAt: new Date('2027-02-14T13:00:00.000Z'),
      },
    ]);
    expect(hold).toMatchObject({ id: 'h1', amount: '600.00', status: 'held' });
  });

  it('prices at the early bird while it runs', async () => {
    const { writer, inserted } = harness({ event: { ...EVENT, earlyBirdPrice: '250.00', earlyBirdUntil: new Date('2027-01-10T00:00:00.000Z') } });
    await writer.insert(REQUEST);
    expect(inserted[0]).toMatchObject({ unitPrice: '250.00', amount: '500.00' });
  });

  it.each<[string, IEventRecord | null]>([
    ['missing', null],
    ['draft', { ...EVENT, status: 'draft' }],
    ['open', { ...EVENT, kind: 'open' }],
    ['unpriced', { ...EVENT, ticketPrice: null }],
    ['ended', { ...EVENT, endsAt: NOW }],
  ])('refuses an event that is not on sale (%s) with 404 before any other lock', async (_, event) => {
    const { writer, steps } = harness({ event });
    expect(await refusal(() => writer.insert(REQUEST))).toMatchObject({
      code: 'NOT_FOUND',
      status: 404,
      message: 'ไม่พบอีเวนต์ที่เปิดขายตั๋ว',
    });
    expect(steps).toEqual(['lock-event']);
  });

  it('refuses a night taken by a confirmed whole bar', async () => {
    const { writer, steps } = harness({ wholeBarTaken: true });
    expect(await refusal(() => writer.insert(REQUEST))).toMatchObject({ code: 'RESERVATION_CONFLICT', status: 409 });
    expect(steps).not.toContain('insert');
  });

  it('refuses more than max per order before counting the phone', async () => {
    const { writer, steps } = harness();
    expect(await refusal(() => writer.insert({ ...REQUEST, qty: 7 }))).toEqual({
      code: 'HOLD_LIMIT',
      status: 409,
      data: { reason: 'per_order', remaining: 6 },
      message: 'เกินจำนวนที่ซื้อได้',
    });
    expect(steps).not.toContain('phone-use');
  });

  it('refuses past max per phone with what the phone may still take', async () => {
    const { writer, steps } = harness({ phoneUse: 9 });
    expect(await refusal(() => writer.insert(REQUEST))).toMatchObject({ code: 'HOLD_LIMIT', data: { reason: 'per_phone', remaining: 1 } });
    expect(steps).not.toContain('counts');
  });

  it('refuses when sold plus held leave fewer seats than asked, never reporting below 0', async () => {
    const short = harness({ counts: { sold: 70, held: 9 } });
    expect(await refusal(() => short.writer.insert(REQUEST))).toEqual({
      code: 'SOLD_OUT',
      status: 409,
      data: { available: 1 },
      message: 'ตั๋วไม่พอ',
    });
    expect(short.steps).not.toContain('insert');
    const over = harness({ counts: { sold: 82, held: 0 } });
    expect(await refusal(() => over.writer.insert(REQUEST))).toMatchObject({ data: { available: 0 } });
  });

  it('takes the last seats exactly', async () => {
    const { writer, inserted } = harness({ counts: { sold: 70, held: 8 } });
    await writer.insert(REQUEST);
    expect(inserted).toHaveLength(1);
  });
});
