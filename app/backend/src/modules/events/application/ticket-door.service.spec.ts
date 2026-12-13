import { Logger } from '@nestjs/common';
import { DomainException } from '../../../common/domain-exception.js';
import type { ITicketRepository } from '../domain/ports/ticket.repository.port.js';
import type {
  IDoorTicket,
  IOtherEvent,
  ITicketCounts,
  ITicketRecord,
  ITicketSearchFilter,
  ITicketSearchRow,
} from '../domain/tickets.types.js';
import { TicketDoorService } from './ticket-door.service.js';

const EVENT_ID = 'e1';
const TICKET: IDoorTicket = { id: 't2', holdId: 'h1', shortCode: 'K7Q2MD', buyerName: 'คุณบี', holdQty: 3 };
const AT = new Date('2027-01-15T13:14:00.000Z');

interface IDoorScript {
  ticket?: IDoorTicket | null;
  otherEvent?: IOtherEvent | null;
  claimedAt?: Date | null;
  purchase?: ITicketRecord[];
  isWithinWindow?: boolean;
  rows?: ITicketSearchRow[];
  counts?: ITicketCounts;
}

interface IDoorHarness {
  service: TicketDoorService;
  calls: string[];
  filters: ITicketSearchFilter[];
}

/** Records every repository call by name, so a test can count the writes. */
function harness(script: IDoorScript = {}): IDoorHarness {
  const calls: string[] = [];
  const filters: ITicketSearchFilter[] = [];
  const record = <T>(name: string, value: T): T => {
    calls.push(name);
    return value;
  };
  const repository: ITicketRepository = {
    existingCodes: async () => record('existingCodes', []),
    insertTickets: async () => record('insertTickets', undefined),
    rotateTokens: async () => record('rotateTokens', undefined),
    findPurchaseByTokenHash: async () => record('findPurchaseByTokenHash', null),
    ticketsOfHold: async () =>
      record('ticketsOfHold', script.purchase ?? [{ id: 't2', shortCode: 'K7Q2MD', checkedInAt: AT }]),
    findDoorTicket: async () => record('findDoorTicket', script.ticket === undefined ? TICKET : script.ticket),
    findOtherEvent: async () => record('findOtherEvent', script.otherEvent ?? null),
    markCheckedIn: async (ticketId, staffId) =>
      record(`markCheckedIn:${ticketId}:${staffId}`, script.claimedAt === undefined ? AT : script.claimedAt),
    findCheckIn: async () => record('findCheckIn', { checkedInAt: AT, checkedInByName: 'แนน' }),
    isWithinDoorWindow: async () => record('isWithinDoorWindow', script.isWithinWindow ?? true),
    doorSummary: async () => record('doorSummary', script.counts ?? { sold: 0, checkedIn: 0 }),
    search: async (filter) => {
      filters.push(filter);
      return record('search', script.rows ?? []);
    },
  };
  return { service: new TicketDoorService(repository), calls, filters };
}

const WRITES = ['insertTickets', 'rotateTokens', 'markCheckedIn'];

function writesOf(calls: string[]): string[] {
  return calls.filter((call) => WRITES.some((write) => call.startsWith(write)));
}

async function refusal(run: () => Promise<unknown>): Promise<DomainException> {
  try {
    await run();
  } catch (error) {
    if (error instanceof DomainException) return error;
    throw error;
  }
  throw new Error('expected a DomainException');
}

const COMMAND = { eventId: EVENT_ID, code: 'K7Q2MD', staffId: 's1' };

describe('TicketDoorService.checkIn', () => {
  let logs: string[];

  beforeEach(() => {
    logs = [];
    vi.spyOn(Logger.prototype, 'log').mockImplementation((message: unknown) => {
      logs.push(String(message));
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('checks in with one write — the conditional update — and lists the purchase in code order', async () => {
    const door = harness({
      purchase: [
        { id: 't1', shortCode: 'A2B3C4', checkedInAt: null },
        { id: 't2', shortCode: 'K7Q2MD', checkedInAt: AT },
        { id: 't3', shortCode: 'M3N4P5', checkedInAt: new Date('2027-01-15T13:00:00.000Z') },
        { id: 't4', shortCode: 'Q6R7S8', checkedInAt: null },
      ],
    });

    const result = await door.service.checkIn(COMMAND);

    expect(result).toEqual({
      shortCode: 'K7Q2MD',
      buyerName: 'คุณบี',
      position: 2,
      holdQty: 3,
      checkedInAt: AT.toISOString(),
      otherUnused: ['A2B3C4', 'Q6R7S8'],
    });
    expect(writesOf(door.calls)).toEqual(['markCheckedIn:t2:s1']);
    expect(logs).toEqual([`ticket.check_in eventId=${EVENT_ID} result=ok`]);
  });

  it('answers TICKET_USED with the stored time and name when the update changes nothing — still one write', async () => {
    const door = harness({ claimedAt: null });

    const error = await refusal(() => door.service.checkIn(COMMAND));

    expect(error.code).toBe('TICKET_USED');
    expect(error.getStatus()).toBe(409);
    expect(error.message).toBe('ตั๋วนี้เข้างานไปแล้ว');
    expect(error.errorData).toEqual({ checkedInAt: AT.toISOString(), checkedInByName: 'แนน' });
    expect(writesOf(door.calls)).toEqual(['markCheckedIn:t2:s1']);
    expect(door.calls).not.toContain('ticketsOfHold');
    expect(logs).toEqual([`ticket.check_in eventId=${EVENT_ID} result=used`]);
  });

  it('answers TICKET_WRONG_EVENT when only another event has the code, without writing', async () => {
    const door = harness({ ticket: null, otherEvent: { title: 'Jazz Night', startsAt: AT } });

    const error = await refusal(() => door.service.checkIn(COMMAND));

    expect(error.code).toBe('TICKET_WRONG_EVENT');
    expect(error.getStatus()).toBe(409);
    expect(error.errorData).toEqual({ eventTitle: 'Jazz Night', startsAt: AT.toISOString() });
    expect(writesOf(door.calls)).toEqual([]);
    expect(logs).toEqual([`ticket.check_in eventId=${EVENT_ID} result=wrong_event`]);
  });

  it('answers TICKET_NOT_FOUND when no event has the code, without writing', async () => {
    const door = harness({ ticket: null, otherEvent: null });

    const error = await refusal(() => door.service.checkIn(COMMAND));

    expect(error.code).toBe('TICKET_NOT_FOUND');
    expect(error.getStatus()).toBe(404);
    expect(error.message).toBe('ไม่พบรหัสนี้');
    expect(writesOf(door.calls)).toEqual([]);
    expect(logs).toEqual([`ticket.check_in eventId=${EVENT_ID} result=not_found`]);
  });

  it('never logs the buyer name or the code', async () => {
    await harness().service.checkIn(COMMAND);

    expect(logs.join('\n')).not.toContain('คุณบี');
    expect(logs.join('\n')).not.toContain('K7Q2MD');
  });
});

describe('TicketDoorService.search', () => {
  it('escapes backslash first, then % and _, and asks no phone match under 4 digits', async () => {
    const door = harness();

    await door.service.search({ eventId: EVENT_ID, q: 'a%_\\' });

    expect(door.filters).toEqual([{ eventId: EVENT_ID, namePattern: 'a\\%\\_\\\\', phoneDigits: null }]);
  });

  it('matches the phone by the digits of q once it has 4 or more', async () => {
    const door = harness();

    await door.service.search({ eventId: EVENT_ID, q: '081-000-4421' });
    await door.service.search({ eventId: EVENT_ID, q: 'บี 442' });

    expect(door.filters.map((filter) => filter.phoneDigits)).toEqual(['0810004421', null]);
  });

  it('answers rows with ISO check-in times and the last 4 phone digits as stored', async () => {
    const door = harness({
      rows: [
        { shortCode: 'A2B3C4', buyerName: 'คุณบี', phoneLast4: '4421', checkedInAt: AT },
        { shortCode: 'T4U5V6', buyerName: 'ต่อ', phoneLast4: null, checkedInAt: null },
      ],
    });

    const rows = await door.service.search({ eventId: EVENT_ID, q: 'บี' });

    expect(rows).toEqual([
      { shortCode: 'A2B3C4', buyerName: 'คุณบี', phoneLast4: '4421', checkedInAt: AT.toISOString() },
      { shortCode: 'T4U5V6', buyerName: 'ต่อ', phoneLast4: null, checkedInAt: null },
    ]);
  });

  it('answers 404 NOT_FOUND for an event outside the door window, without searching', async () => {
    const door = harness({ isWithinWindow: false });

    const error = await refusal(() => door.service.search({ eventId: EVENT_ID, q: 'บี' }));

    expect(error.code).toBe('NOT_FOUND');
    expect(error.getStatus()).toBe(404);
    expect(door.calls).not.toContain('search');
  });
});

describe('TicketDoorService.summary', () => {
  it('answers the counts of an event inside the door window', async () => {
    const door = harness({ counts: { sold: 80, checkedIn: 73 } });

    const summary = await door.service.summary({ eventId: EVENT_ID });

    expect(summary).toEqual({ sold: 80, checkedIn: 73 });
    expect(door.calls).toEqual(['isWithinDoorWindow', 'doorSummary']);
  });

  it('answers 404 NOT_FOUND for an event outside the door window, without counting', async () => {
    const door = harness({ isWithinWindow: false });

    const error = await refusal(() => door.service.summary({ eventId: EVENT_ID }));

    expect(error.code).toBe('NOT_FOUND');
    expect(error.getStatus()).toBe(404);
    expect(error.message).toBe('ไม่พบอีเวนต์');
    expect(door.calls).not.toContain('doorSummary');
  });
});
