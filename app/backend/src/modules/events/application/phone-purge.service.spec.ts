import { Logger } from '@nestjs/common';
import type { IReservationRepository } from '../domain/ports/reservation.repository.port.js';
import type { ITicketHoldRepository } from '../domain/ports/ticket-hold.repository.port.js';
import { PhonePurgeService } from './phone-purge.service.js';

vi.mock('@nestjs-cls/transactional', () => ({
  Transactional: () => (_target: unknown, _key: string, descriptor: PropertyDescriptor) => descriptor,
}));

type PurgePort = Pick<IReservationRepository, 'findPhonesDueForPurge' | 'clearPhones'>;

interface IFakeTable {
  port: PurgePort;
  limits: number[];
  cleared: string[][];
}

interface IHarness {
  service: PhonePurgeService;
  reservations: IFakeTable;
  holds: IFakeTable;
}

/** Batches are handed out in order; `shortBy` makes clearPhones report that many rows fewer. */
function fakeTable(batches: string[][], shortBy = 0): IFakeTable {
  const limits: number[] = [];
  const cleared: string[][] = [];
  const queue = [...batches];
  const port: PurgePort = {
    findPhonesDueForPurge: async (limit) => {
      limits.push(limit);
      return queue.shift() ?? [];
    },
    clearPhones: async (ids) => {
      cleared.push(ids);
      return Math.max(0, ids.length - shortBy);
    },
  };
  return { port, limits, cleared };
}

function harness(reservations: IFakeTable, holds: IFakeTable = fakeTable([])): IHarness {
  const service = new PhonePurgeService(reservations.port as IReservationRepository, holds.port as ITicketHoldRepository);
  return { service, reservations, holds };
}

function captured(level: 'log' | 'warn'): string[] {
  const messages: string[] = [];
  vi.spyOn(Logger.prototype, level).mockImplementation((message: unknown) => {
    messages.push(String(message));
  });
  return messages;
}

describe('PhonePurgeService', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('clears batches of 500 until one comes back empty and logs only the count', async () => {
    const logged = captured('log');
    const h = harness(fakeTable([['a', 'b'], ['c']]));
    expect(await h.service.purgeDuePhones()).toBe(3);
    expect(h.reservations.limits).toEqual([500, 500, 500]);
    expect(h.reservations.cleared).toEqual([['a', 'b'], ['c'], []]);
    expect(logged).toEqual(['reservation.phones_purged count=3', 'ticket_hold.phones_purged count=0']);
  });

  it('stops with a warning when a batch clears fewer rows than it selected', async () => {
    const warned = captured('warn');
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const h = harness(fakeTable([['a', 'b'], ['c']], 1));
    expect(await h.service.purgeDuePhones()).toBe(1);
    expect(h.reservations.cleared).toEqual([['a', 'b']]);
    expect(warned).toEqual(['reservation.phone_purge stopped: batch cleared 1 of 2']);
  });

  it('then clears ticket buyer phones the same way and returns both counts (BRIEF-141 P-5)', async () => {
    const logged = captured('log');
    const h = harness(fakeTable([['r1']]), fakeTable([['h1', 'h2'], ['h3']]));
    expect(await h.service.purgeDuePhones()).toBe(4);
    expect(h.holds.limits).toEqual([500, 500, 500]);
    expect(h.holds.cleared).toEqual([['h1', 'h2'], ['h3'], []]);
    expect(logged).toEqual(['reservation.phones_purged count=1', 'ticket_hold.phones_purged count=3']);
  });

  it('stops the ticket loop alone when one of its batches comes up short', async () => {
    const warned = captured('warn');
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const h = harness(fakeTable([['r1']]), fakeTable([['h1', 'h2']], 1));
    expect(await h.service.purgeDuePhones()).toBe(2);
    expect(warned).toEqual(['ticket_hold.phone_purge stopped: batch cleared 1 of 2']);
  });
});
