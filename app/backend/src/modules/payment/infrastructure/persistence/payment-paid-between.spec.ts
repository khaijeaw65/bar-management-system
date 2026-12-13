import { TransactionHost } from '@nestjs-cls/transactional';
import type { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import { ClsService } from 'nestjs-cls';
import { PaymentTypeormRepository } from './payment.typeorm-repository.js';

const ROW = {
  id: '11111111-1111-4111-8111-111111111111',
  seat_label: '',
  amount: '600.00',
  method: 'promptpay',
  status: 'completed',
  confirmed_via: 'manual',
  status_reason: 'direct_transfer',
  status_note: null,
  paid_at: new Date('2026-12-09T13:00:00.000Z'),
  confirmed_by_name: 'ต้น',
};

/** `findPaidBetween` only touches `txHost.tx.query`; the host and CLS are built from their prototypes. */
function repositoryAnswering(result: unknown): PaymentTypeormRepository {
  const txHost: TransactionHost<TransactionalAdapterTypeOrm> = Object.create(TransactionHost.prototype);
  Object.defineProperty(txHost, 'tx', { value: { query: async () => result } });
  const cls: ClsService = Object.create(ClsService.prototype);
  return new PaymentTypeormRepository(txHost, cls);
}

describe('PaymentTypeormRepository.findPaidBetween', () => {
  const from = new Date('2026-12-09T11:00:00.000Z');
  const to = new Date('2026-12-09T19:10:00.000Z');

  it('maps a row; a seat-less visit keeps the SQL COALESCE label ""', async () => {
    const [record] = await repositoryAnswering([ROW]).findPaidBetween(from, to);
    expect(record).toEqual({
      id: ROW.id,
      seatLabel: '',
      amount: '600.00',
      method: 'promptpay',
      status: 'completed',
      confirmedVia: 'manual',
      statusReason: 'direct_transfer',
      statusNote: null,
      paidAt: ROW.paid_at,
      confirmedByName: 'ต้น',
    });
  });

  it('throws on a result that is not an array instead of reading it as no payments (CORE-02)', async () => {
    await expect(repositoryAnswering({ rows: [] }).findPaidBetween(from, to)).rejects.toThrow();
  });

  it('throws when seat_label is missing instead of inventing ""', async () => {
    const { seat_label: _missing, ...withoutLabel } = ROW;
    await expect(repositoryAnswering([withoutLabel]).findPaidBetween(from, to)).rejects.toThrow();
  });
});
