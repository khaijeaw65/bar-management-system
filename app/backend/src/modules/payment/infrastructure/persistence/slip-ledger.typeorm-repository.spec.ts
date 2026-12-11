import { describe, expect, it, vi, beforeEach } from 'vitest';
import type { TransactionHost } from '@nestjs-cls/transactional';
import type { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import { QueryFailedError } from 'typeorm';
import { DomainException } from '../../../../common/domain-exception.js';
import { SlipLedgerTypeormRepository } from './slip-ledger.typeorm-repository.js';

const SLIP = { transRef: 'REF-1', ownerType: 'payment', ownerId: '11111111-1111-4111-8111-111111111111' } as const;

function driverFailure(code: string, constraint: string): QueryFailedError {
  return new QueryFailedError('INSERT INTO used_slip', [], Object.assign(new Error('duplicate key'), { code, constraint }));
}

describe('SlipLedgerTypeormRepository', () => {
  let repository: SlipLedgerTypeormRepository;
  let txHost: { tx: { query: ReturnType<typeof vi.fn> } };

  beforeEach(() => {
    txHost = { tx: { query: vi.fn().mockResolvedValue([]) } };
    repository = new SlipLedgerTypeormRepository(
      txHost as unknown as TransactionHost<TransactionalAdapterTypeOrm>,
    );
  });

  it('inserts the reference, owner type and owner id, leaving used_at to the database', async () => {
    await repository.spend(SLIP);
    expect(txHost.tx.query).toHaveBeenCalledWith(
      'INSERT INTO used_slip (slip_trans_ref, owner_type, owner_id) VALUES ($1, $2, $3)',
      ['REF-1', 'payment', SLIP.ownerId],
    );
  });

  it('maps the used_slip primary-key violation to SLIP_ALREADY_USED 409 with no error data', async () => {
    txHost.tx.query.mockRejectedValueOnce(driverFailure('23505', 'used_slip_pkey'));
    const error = await repository.spend(SLIP).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(DomainException);
    expect(error).toMatchObject({ code: 'SLIP_ALREADY_USED', errorData: null });
    expect((error as DomainException).getStatus()).toBe(409);
  });

  it('rethrows a unique violation on another constraint unchanged', async () => {
    const failure = driverFailure('23505', 'payment_slip_trans_ref_key');
    txHost.tx.query.mockRejectedValueOnce(failure);
    await expect(repository.spend(SLIP)).rejects.toBe(failure);
  });

  it('rethrows an error that is not a QueryFailedError unchanged', async () => {
    const failure = new Error('connection lost');
    txHost.tx.query.mockRejectedValueOnce(failure);
    await expect(repository.spend(SLIP)).rejects.toBe(failure);
  });
});
