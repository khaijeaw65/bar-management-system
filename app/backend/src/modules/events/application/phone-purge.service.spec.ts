import { Logger } from '@nestjs/common';
import type { IReservationRepository } from '../domain/ports/reservation.repository.port.js';
import { PhonePurgeService } from './phone-purge.service.js';

vi.mock('@nestjs-cls/transactional', () => ({
  Transactional: () => (_target: unknown, _key: string, descriptor: PropertyDescriptor) => descriptor,
}));

interface IHarness {
  service: PhonePurgeService;
  limits: number[];
  cleared: string[][];
}

/** Batches are handed out in order; `shortBy` makes clearPhones report that many rows fewer. */
function harness(batches: string[][], shortBy = 0): IHarness {
  const limits: number[] = [];
  const cleared: string[][] = [];
  const queue = [...batches];
  const repository: Pick<IReservationRepository, 'findPhonesDueForPurge' | 'clearPhones'> = {
    findPhonesDueForPurge: async (limit) => {
      limits.push(limit);
      return queue.shift() ?? [];
    },
    clearPhones: async (ids) => {
      cleared.push(ids);
      return Math.max(0, ids.length - shortBy);
    },
  };
  return { service: new PhonePurgeService(repository as IReservationRepository), limits, cleared };
}

describe('PhonePurgeService', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('clears batches of 500 until one comes back empty and logs only the count', async () => {
    const logged: string[] = [];
    vi.spyOn(Logger.prototype, 'log').mockImplementation((message: unknown) => {
      logged.push(String(message));
    });
    const h = harness([['a', 'b'], ['c']]);
    expect(await h.service.purgeDuePhones()).toBe(3);
    expect(h.limits).toEqual([500, 500, 500]);
    expect(h.cleared).toEqual([['a', 'b'], ['c'], []]);
    expect(logged).toEqual(['reservation.phones_purged count=3']);
  });

  it('stops with a warning when a batch clears fewer rows than it selected', async () => {
    const warned: string[] = [];
    vi.spyOn(Logger.prototype, 'warn').mockImplementation((message: unknown) => {
      warned.push(String(message));
    });
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const h = harness([['a', 'b'], ['c']], 1);
    expect(await h.service.purgeDuePhones()).toBe(1);
    expect(h.cleared).toEqual([['a', 'b']]);
    expect(warned).toEqual(['reservation.phone_purge stopped: batch cleared 1 of 2']);
  });
});
