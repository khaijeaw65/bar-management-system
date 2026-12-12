import type {
  INewPaymentRefund,
  IPaidPaymentRecord,
  NewPayment,
  PaymentRecord,
  TodayPaymentRecord,
} from '../domain/payment.types.js';
import { PaymentRepository } from '../domain/ports/payment.repository.port.js';
import { PaymentWindowQuery } from './payment-window.query.js';

const ROW: IPaidPaymentRecord = {
  id: 'p-1',
  seatLabel: 'T3',
  amount: '600.00',
  method: 'promptpay',
  status: 'completed',
  confirmedVia: 'manual',
  statusReason: 'direct_transfer',
  statusNote: null,
  paidAt: new Date('2026-12-09T13:00:00.000Z'),
  confirmedByName: 'ต้น',
};

class WindowPayments extends PaymentRepository {
  public calls: Array<[Date, Date]> = [];

  public async findPaidBetween(from: Date, toExclusive: Date): Promise<IPaidPaymentRecord[]> {
    this.calls.push([from, toExclusive]);
    return [ROW];
  }

  public async insert(_payment: NewPayment): Promise<PaymentRecord> {
    throw new Error('unused');
  }

  public async lockAttemptParts(): Promise<PaymentRecord[]> {
    throw new Error('unused');
  }

  public async listAttempt(): Promise<PaymentRecord[]> {
    throw new Error('unused');
  }

  public async insertRefund(_refund: INewPaymentRefund): Promise<void> {
    throw new Error('unused');
  }

  public async save(): Promise<PaymentRecord> {
    throw new Error('unused');
  }

  public async findById(): Promise<PaymentRecord | null> {
    throw new Error('unused');
  }

  public async findPendingByVisit(): Promise<PaymentRecord | null> {
    throw new Error('unused');
  }

  public async hasPending(): Promise<boolean> {
    throw new Error('unused');
  }

  public async listByVisit(): Promise<PaymentRecord[]> {
    throw new Error('unused');
  }

  public async coveredOrderIds(): Promise<string[]> {
    throw new Error('unused');
  }

  public async pendingVisitIds(): Promise<string[]> {
    throw new Error('unused');
  }

  public async findToday(): Promise<TodayPaymentRecord[]> {
    throw new Error('unused');
  }
}

describe('PaymentWindowQuery', () => {
  it('passes the window to the repository and returns its rows unchanged', async () => {
    const payments = new WindowPayments();
    const from = new Date('2026-12-09T11:00:00.000Z');
    const to = new Date('2026-12-09T19:10:00.000Z');

    await expect(new PaymentWindowQuery(payments).paidBetween(from, to)).resolves.toEqual([ROW]);
    expect(payments.calls).toEqual([[from, to]]);
  });
});
