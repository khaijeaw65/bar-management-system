import { describe, expect, it } from 'vitest';
import type { TransactionHost } from '@nestjs-cls/transactional';
import type { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import { ReservationNightLockTypeorm } from './reservation-night-lock.typeorm.js';

function lockWith(calls: unknown[][]): ReservationNightLockTypeorm {
  const txHost = {
    tx: {
      query: async (_sql: string, params: unknown[]): Promise<unknown[]> => {
        calls.push(params);
        return [];
      },
    },
  } as Pick<TransactionHost<TransactionalAdapterTypeOrm>, 'tx'>;
  return new ReservationNightLockTypeorm(txHost as TransactionHost<TransactionalAdapterTypeOrm>);
}

describe('ReservationNightLockTypeorm', () => {
  it('locks every Bangkok date the window touches, ascending, in one statement', async () => {
    const calls: unknown[][] = [];
    await lockWith(calls).acquire({
      startsAt: new Date('2027-01-15T19:00:00+07:00'),
      endsAt: new Date('2027-01-16T02:00:00+07:00'),
    });
    expect(calls).toEqual([[['2027-01-15', '2027-01-16']]]);
  });

  it('uses the Bangkok date, not the UTC one, and one date for a same-night window', async () => {
    const calls: unknown[][] = [];
    await lockWith(calls).acquire({
      startsAt: new Date('2027-01-15T17:30:00.000Z'),
      endsAt: new Date('2027-01-15T18:00:00.000Z'),
    });
    expect(calls).toEqual([[['2027-01-16']]]);
  });
});
