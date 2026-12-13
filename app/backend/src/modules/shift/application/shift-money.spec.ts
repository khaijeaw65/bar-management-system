import type { IPaidPaymentRecord } from '../../payment/domain/payment.types.js';
import type { IShiftCheckRecord } from '../domain/shift.types.js';
import {
  completedRows,
  handConfirmedItems,
  manualRows,
  summaryOf,
  totalsOf,
  unclassifiedRows,
} from './shift-money.js';

let counter = 0;

function paid(overrides: Partial<IPaidPaymentRecord>): IPaidPaymentRecord {
  counter += 1;
  return {
    id: `p-${counter}`,
    seatLabel: 'T1',
    amount: '100.00',
    method: 'cash',
    status: 'completed',
    confirmedVia: 'cash',
    statusReason: null,
    statusNote: null,
    paidAt: new Date('2026-12-09T12:00:00.000Z'),
    confirmedByName: 'ต้น',
    ...overrides,
  };
}

function tick(paymentId: string): IShiftCheckRecord {
  return { id: `k-${paymentId}`, paymentId, checkedByName: 'บีม', checkedAt: new Date('2026-12-09T15:40:00.000Z'), note: null };
}

describe('shift money rule (P-3)', () => {
  it('buckets by confirmed_via, never by method, and sums in satang', () => {
    const rows = [
      paid({ method: 'promptpay', confirmedVia: 'slip_verify', amount: '1000.10' }),
      paid({ method: 'promptpay', confirmedVia: 'webhook', amount: '199.95' }),
      paid({ method: 'promptpay', confirmedVia: 'manual', amount: '600.00' }),
      paid({ method: 'promptpay', confirmedVia: 'cash', amount: '300.00' }),
      paid({ method: 'cash', confirmedVia: 'cash', amount: '0.05' }),
    ];
    const totals = totalsOf(rows, []);
    expect(totals).toEqual({
      transferVerified: '1200.05',
      transferManual: '600.00',
      cash: '300.05',
      manualCount: 1,
      manualUnchecked: 1,
    });
    expect(summaryOf(totals)).toEqual({ ...totals, total: '2100.10' });
  });

  it('counts only live ticks of hand-confirmed payments as checked', () => {
    const manualA = paid({ confirmedVia: 'manual' });
    const manualB = paid({ confirmedVia: 'manual' });
    const totals = totalsOf([manualA, manualB], [tick(manualA.id), tick('not-in-window')]);
    expect(totals).toMatchObject({ manualCount: 2, manualUnchecked: 1 });
  });

  it('puts a completed row with no confirmed_via in no bucket and reports it as unclassified', () => {
    const orphan = paid({ confirmedVia: null, amount: '999.00' });
    const totals = totalsOf([orphan, paid({ amount: '50.00' })], []);
    expect(summaryOf(totals)).toMatchObject({ cash: '50.00', total: '50.00', transferVerified: '0.00' });
    expect(unclassifiedRows([orphan, paid({})])).toEqual([orphan]);
  });

  it('keeps completed rows only for an open shift, any status for the closed list', () => {
    const refunded = paid({ confirmedVia: 'manual', status: 'refunded' });
    const pending = paid({ confirmedVia: null, status: 'pending' });
    const done = paid({ confirmedVia: 'manual' });
    expect(completedRows([refunded, pending, done])).toEqual([done]);
    expect(manualRows([refunded, pending, done])).toEqual([refunded, done]);
  });

  it('builds the hand-confirmed item with the confirmer, the paid time and the live tick', () => {
    const row = paid({ confirmedVia: 'manual', statusReason: 'direct_transfer', statusNote: 'โอนตรง', seatLabel: 'T3' });
    expect(handConfirmedItems([row], [tick(row.id)])).toEqual([
      {
        paymentId: row.id,
        tableLabel: 'T3',
        amount: '100.00',
        confirmedByName: 'ต้น',
        confirmedAt: '2026-12-09T12:00:00.000Z',
        reason: 'direct_transfer',
        note: 'โอนตรง',
        checked: { byName: 'บีม', at: '2026-12-09T15:40:00.000Z', note: null },
      },
    ]);
    expect(handConfirmedItems([row], [])[0]?.checked).toBeNull();
  });
});
