import { Logger } from '@nestjs/common';
import { PaymentRepository } from '../../payment/domain/ports/payment.repository.port.js';
import { PaymentWindowQuery } from '../../payment/application/payment-window.query.js';
import type { IPaidPaymentRecord } from '../../payment/domain/payment.types.js';
import { IShiftRepository } from '../domain/ports/shift.repository.port.js';
import type { IShiftCheckRecord, IShiftRecord, IShiftWindow } from '../domain/shift.types.js';
import { ShiftSummaryQuery } from './shift-summary.query.js';

const WINDOW: IShiftWindow = { start: new Date('2026-12-09T11:00:00.000Z'), end: new Date('2026-12-09T15:30:00.000Z') };

function paid(id: string, overrides: Partial<IPaidPaymentRecord>): IPaidPaymentRecord {
  return {
    id,
    seatLabel: 'T1',
    amount: '100.00',
    method: 'promptpay',
    status: 'completed',
    confirmedVia: 'manual',
    statusReason: 'direct_transfer',
    statusNote: null,
    paidAt: new Date('2026-12-09T12:00:00.000Z'),
    confirmedByName: 'ต้น',
    ...overrides,
  };
}

/** Only `paidBetween` is used; the parent's repository is never reached. */
class StubWindow extends PaymentWindowQuery {
  public rows: IPaidPaymentRecord[] = [];
  public windows: Array<[Date, Date]> = [];

  public constructor() {
    super(Object.create(PaymentRepository.prototype));
  }

  public override async paidBetween(from: Date, toExclusive: Date): Promise<IPaidPaymentRecord[]> {
    this.windows.push([from, toExclusive]);
    return this.rows;
  }
}

class TickOnlyShifts extends IShiftRepository {
  public checks: IShiftCheckRecord[] = [];
  public reads: string[] = [];

  public async liveChecks(shiftId: string): Promise<IShiftCheckRecord[]> {
    this.reads.push(shiftId);
    return this.checks;
  }

  public async insert(): Promise<string> {
    throw new Error('unused');
  }

  public async findById(): Promise<IShiftRecord | null> {
    throw new Error('unused');
  }

  public async findOpen(): Promise<IShiftRecord | null> {
    throw new Error('unused');
  }

  public async lockOpen(): Promise<IShiftRecord | null> {
    throw new Error('unused');
  }

  public async lockById(): Promise<IShiftRecord | null> {
    throw new Error('unused');
  }

  public async listByBusinessDate(): Promise<IShiftRecord[]> {
    throw new Error('unused');
  }

  public async close(): Promise<void> {
    throw new Error('unused');
  }

  public async review(): Promise<void> {
    throw new Error('unused');
  }

  public async findLiveCheck(): Promise<IShiftCheckRecord | null> {
    throw new Error('unused');
  }

  public async insertCheck(): Promise<void> {
    throw new Error('unused');
  }

  public async removeCheck(): Promise<void> {
    throw new Error('unused');
  }
}

describe('ShiftSummaryQuery', () => {
  let window: StubWindow;
  let shifts: TickOnlyShifts;
  let query: ShiftSummaryQuery;

  beforeEach(() => {
    window = new StubWindow();
    shifts = new TickOnlyShifts();
    query = new ShiftSummaryQuery(window, shifts);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('reads exactly [windowStart, end) once and the live ticks once', async () => {
    await query.live('s-1', WINDOW);
    expect(window.windows).toEqual([[WINDOW.start, WINDOW.end]]);
    expect(shifts.reads).toEqual(['s-1']);
  });

  it('live: completed rows only, in buckets and in the list', async () => {
    window.rows = [
      paid('m-1', {}),
      paid('m-2', { status: 'refunded' }),
      paid('v-1', { confirmedVia: 'slip_verify', amount: '1000.00' }),
      paid('x-1', { confirmedVia: null, status: 'pending' }),
    ];
    const money = await query.live('s-1', WINDOW);
    expect(money.totals).toEqual({
      transferVerified: '1000.00',
      transferManual: '100.00',
      cash: '0.00',
      manualCount: 1,
      manualUnchecked: 1,
    });
    expect(money.handConfirmed.map((item) => item.paymentId)).toEqual(['m-1']);
  });

  it('snapshot and closed list keep hand-confirmed rows of any status; totals stay completed-only', async () => {
    window.rows = [paid('m-1', {}), paid('m-2', { status: 'refunded' })];
    const snapshot = await query.snapshot('s-1', WINDOW);
    expect(snapshot.totals).toMatchObject({ transferManual: '100.00', manualCount: 1 });
    expect(snapshot.handConfirmed.map((item) => item.paymentId)).toEqual(['m-1', 'm-2']);
    expect((await query.closedList('s-1', WINDOW)).map((item) => item.paymentId)).toEqual(['m-1', 'm-2']);
  });

  it('logs a completed row with no confirmed_via at warn, with its id only', async () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    window.rows = [paid('orphan', { confirmedVia: null, amount: '999.00' })];
    const money = await query.live('s-1', WINDOW);
    expect(money.totals).toMatchObject({ transferVerified: '0.00', transferManual: '0.00', cash: '0.00' });
    expect(warn).toHaveBeenCalledWith('shift.unclassified_payment paymentId=orphan');
  });

  it('tick target: only a completed hand-confirmed payment of the window', async () => {
    window.rows = [paid('m-1', {}), paid('m-2', { status: 'refunded' }), paid('v-1', { confirmedVia: 'slip_verify' })];
    await expect(query.tickTarget(WINDOW, 'm-1')).resolves.toMatchObject({ id: 'm-1' });
    await expect(query.tickTarget(WINDOW, 'm-2')).resolves.toBeNull();
    await expect(query.tickTarget(WINDOW, 'v-1')).resolves.toBeNull();
    await expect(query.tickTarget(WINDOW, 'missing')).resolves.toBeNull();
  });
});
