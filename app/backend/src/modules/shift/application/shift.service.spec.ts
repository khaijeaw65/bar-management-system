import { Logger } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { AuditLogService } from '../../../common/audit/audit-log.service.js';
import type { AuditRecord } from '../../../common/audit/audit-log.types.js';
import { Clock } from '../../../common/clock.js';
import { PaymentWindowQuery } from '../../payment/application/payment-window.query.js';
import type { IPaidPaymentRecord } from '../../payment/domain/payment.types.js';
import { PaymentRepository } from '../../payment/domain/ports/payment.repository.port.js';
import { VenueSettingsService } from '../../venue/application/venue-settings.service.js';
import { VisitService } from '../../venue/application/visit.service.js';
import { IShiftRepository } from '../domain/ports/shift.repository.port.js';
import { ShiftAlreadyOpenError, ShiftCheckTakenError } from '../domain/shift.errors.js';
import type {
  INewShift,
  INewShiftCheck,
  IShiftCheckRecord,
  IShiftCheckRemoval,
  IShiftClose,
  IShiftRecord,
  IShiftReview,
} from '../domain/shift.types.js';
import { ShiftCheckService } from './shift-check.service.js';
import { ShiftReadService } from './shift-read.service.js';
import { ShiftSummaryQuery } from './shift-summary.query.js';
import { ShiftService } from './shift.service.js';

const MANAGER = 'staff-manager';
const OPENED_AT = new Date('2026-12-09T11:00:00.000Z'); // 18:00 Bangkok

class FixedClock extends Clock {
  public current = new Date('2026-12-09T15:30:00.000Z');

  public now(): Date {
    return new Date(this.current.getTime());
  }
}

class StubWindow extends PaymentWindowQuery {
  public rows: IPaidPaymentRecord[] = [];
  public reads = 0;

  public constructor() {
    super(Object.create(PaymentRepository.prototype));
  }

  public override async paidBetween(): Promise<IPaidPaymentRecord[]> {
    this.reads += 1;
    return this.rows;
  }
}

/** In-memory shifts with the I-1 rule; `calls` records the order of repository calls. */
class MemoryShifts extends IShiftRepository {
  public shifts: IShiftRecord[] = [];
  public checks: Array<IShiftCheckRecord & { shiftId: string; deletedAt: Date | null }> = [];
  public calls: string[] = [];
  public conflictsOnInsert = 0;
  public conflictsOnCheck = 0;
  public openAfterConflict: IShiftRecord | null = null;

  public async insert(shift: INewShift): Promise<string> {
    this.calls.push('insert');
    if (this.conflictsOnInsert > 0) return this.conflict();
    const id = `shift-${this.shifts.length + 1}`;
    this.shifts.push(record({ id, businessDate: shift.businessDate, openedAt: shift.openedAt, windowStart: shift.openedAt, note: shift.note }));
    return id;
  }

  public async findById(id: string): Promise<IShiftRecord | null> {
    return this.shifts.find((shift) => shift.id === id) ?? null;
  }

  public async findOpen(): Promise<IShiftRecord | null> {
    this.calls.push('findOpen');
    return this.shifts.find((shift) => shift.closedAt === null) ?? this.openAfterConflict;
  }

  public async lockOpen(): Promise<IShiftRecord | null> {
    this.calls.push('lockOpen');
    return this.shifts.find((shift) => shift.closedAt === null) ?? null;
  }

  public async lockById(id: string): Promise<IShiftRecord | null> {
    this.calls.push('lockById');
    return this.findById(id);
  }

  public async listByBusinessDate(): Promise<IShiftRecord[]> {
    return [...this.shifts].reverse();
  }

  public async close(close: IShiftClose): Promise<void> {
    this.calls.push('close');
    this.replace(close.shiftId, { closedAt: close.closedAt, closedByName: 'บีม', totals: close.totals, openTabCount: close.openTabCount });
  }

  public async review(review: IShiftReview): Promise<void> {
    this.calls.push('review');
    const shift = this.shifts.find((row) => row.id === review.shiftId);
    this.replace(review.shiftId, { reviewedAt: review.reviewedAt, reviewedByName: review.reviewedBy, note: review.note ?? shift?.note ?? null });
  }

  public async liveChecks(shiftId: string): Promise<IShiftCheckRecord[]> {
    this.calls.push('liveChecks');
    return this.checks.filter((check) => check.shiftId === shiftId && check.deletedAt === null);
  }

  public async findLiveCheck(shiftId: string, paymentId: string): Promise<IShiftCheckRecord | null> {
    const live = await this.liveChecks(shiftId);
    return live.find((check) => check.paymentId === paymentId) ?? null;
  }

  public async insertCheck(check: INewShiftCheck): Promise<void> {
    this.calls.push('insertCheck');
    if (this.conflictsOnCheck > 0) {
      this.conflictsOnCheck -= 1;
      this.addCheck(check);
      throw new ShiftCheckTakenError();
    }
    this.addCheck(check);
  }

  public async removeCheck(removal: IShiftCheckRemoval): Promise<void> {
    this.calls.push('removeCheck');
    const check = this.checks.find((row) => row.id === removal.checkId);
    if (check) check.deletedAt = removal.deletedAt;
  }

  private conflict(): never {
    this.conflictsOnInsert -= 1;
    throw new ShiftAlreadyOpenError();
  }

  private addCheck(check: INewShiftCheck): void {
    const id = `check-${this.checks.length + 1}`;
    this.checks.push({ id, shiftId: check.shiftId, paymentId: check.paymentId, checkedByName: 'บีม', checkedAt: check.checkedAt, note: check.note, deletedAt: null });
  }

  private replace(id: string, changes: Partial<IShiftRecord>): void {
    this.shifts = this.shifts.map((shift) => (shift.id === id ? { ...shift, ...changes } : shift));
  }
}

function record(overrides: Partial<IShiftRecord>): IShiftRecord {
  return {
    id: 'shift-1',
    businessDate: '2026-12-09',
    windowStart: OPENED_AT,
    openedAt: OPENED_AT,
    openedByName: 'บีม',
    closedAt: null,
    closedByName: null,
    reviewedAt: null,
    reviewedByName: null,
    note: null,
    totals: null,
    openTabCount: null,
    ...overrides,
  };
}

function manual(id: string, overrides: Partial<IPaidPaymentRecord> = {}): IPaidPaymentRecord {
  return {
    id,
    seatLabel: 'T3',
    amount: '600.00',
    method: 'promptpay',
    status: 'completed',
    confirmedVia: 'manual',
    statusReason: 'direct_transfer',
    statusNote: null,
    paidAt: new Date('2026-12-09T13:00:00.000Z'),
    confirmedByName: 'ต้น',
    ...overrides,
  };
}

describe('shift services', () => {
  let shifts: MemoryShifts;
  let window: StubWindow;
  let clock: FixedClock;
  let audits: AuditRecord[];
  let shiftService: ShiftService;
  let checkService: ShiftCheckService;
  let readService: ShiftReadService;

  beforeAll(() => {
    new TransactionHost({
      wrapWithTransaction: async (_options: unknown, fn: () => Promise<unknown>) => fn(),
      getFallbackInstance: () => ({}),
    } as never);
  });

  beforeEach(() => {
    shifts = new MemoryShifts();
    window = new StubWindow();
    clock = new FixedClock();
    audits = [];
    const summary = new ShiftSummaryQuery(window, shifts);
    const venues: VenueSettingsService = Object.create(VenueSettingsService.prototype);
    venues.businessDayRule = async () => ({ cutoff: '06:00', previous: null });
    const auditLog: AuditLogService = Object.create(AuditLogService.prototype);
    auditLog.record = async (input: AuditRecord) => {
      audits.push(input);
    };
    const visits: VisitService = Object.create(VisitService.prototype);
    visits.listLive = async () => {
      shifts.calls.push('listLive');
      return [{ id: 'v-1', seatLabel: 'C4', openedAt: new Date('2026-12-09T11:30:00.000Z') }];
    };
    shiftService = new ShiftService(shifts, summary, venues, visits, clock);
    checkService = new ShiftCheckService(shifts, summary, auditLog, clock);
    readService = new ShiftReadService(shifts, summary, visits, clock);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('open', () => {
    it('stamps the Clock time and the business date by the venue cut-off', async () => {
      clock.current = new Date('2026-12-09T19:10:00.000Z'); // 02:10 Bangkok next day → still the 9th
      const opened = await shiftService.open({ staffId: MANAGER, note: 'กะดึก' });
      expect(opened).toMatchObject({ businessDate: '2026-12-09', openedAt: '2026-12-09T19:10:00.000Z', status: 'open', note: 'กะดึก' });
    });

    it('answers 409 SHIFT_ALREADY_OPEN with details read after the failed insert', async () => {
      shifts.conflictsOnInsert = 1;
      shifts.openAfterConflict = record({ id: 'held', openedByName: 'ต้น' });
      await expect(shiftService.open({ staffId: MANAGER, note: null })).rejects.toMatchObject({
        code: 'SHIFT_ALREADY_OPEN',
        status: 409,
        errorData: { details: { shiftId: 'held', openedByName: 'ต้น', openedAt: OPENED_AT.toISOString() } },
      });
      expect(shifts.calls).toEqual(['insert', 'findOpen']);
    });

    it('retries the insert once when the open shift closed in between', async () => {
      shifts.conflictsOnInsert = 1;
      const opened = await shiftService.open({ staffId: MANAGER, note: null });
      expect(opened.status).toBe('open');
      expect(shifts.calls).toEqual(['insert', 'findOpen', 'insert']);
    });
  });

  describe('close', () => {
    it('locks first, reads the window and ticks once each, then writes the snapshot', async () => {
      shifts.shifts = [record({})];
      window.rows = [manual('m-1'), manual('m-2'), manual('c-1', { confirmedVia: 'cash', amount: '420.00' })];
      shifts.checks = [{ id: 'k-1', shiftId: 'shift-1', paymentId: 'm-1', checkedByName: 'บีม', checkedAt: clock.now(), note: null, deletedAt: null }];
      const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);

      const closed = await shiftService.close(MANAGER);
      // DR-065: the live visits are read after the lock and stored with the totals in the one close write.
      expect(shifts.calls).toEqual(['lockOpen', 'liveChecks', 'listLive', 'close']);
      expect(closed.openTabCount).toBe(1);
      expect(shifts.shifts[0]?.openTabCount).toBe(1);
      expect(window.reads).toBe(1);
      expect(closed.summary).toEqual({
        transferVerified: '0.00',
        transferManual: '1200.00',
        cash: '420.00',
        total: '1620.00',
        manualCount: 2,
        manualUnchecked: 1,
      });
      expect(closed.shift).toMatchObject({ status: 'closed', closedAt: clock.now().toISOString() });
      expect(log).toHaveBeenCalledWith('shift.closed shiftId=shift-1 verified=0.00 manual=1200.00 cash=420.00 manualUnchecked=1');
    });

    it('warns about an unclassified payment after the close, with its id only', async () => {
      shifts.shifts = [record({})];
      window.rows = [manual('orphan', { confirmedVia: null })];
      vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
      const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
      const closed = await shiftService.close(MANAGER);
      expect(closed.summary.total).toBe('0.00');
      expect(warn).toHaveBeenCalledWith('shift.unclassified_payment paymentId=orphan');
    });

    it('answers 409 NO_OPEN_SHIFT and writes nothing when no shift is open', async () => {
      await expect(shiftService.close(MANAGER)).rejects.toMatchObject({ code: 'NO_OPEN_SHIFT', status: 409 });
      expect(shifts.calls).toEqual(['lockOpen']);
    });
  });

  describe('review', () => {
    const totals = { transferVerified: '0.00', transferManual: '0.00', cash: '0.00', manualCount: 0, manualUnchecked: 0 };

    it('first review wins: a repeat returns the stored review and writes nothing', async () => {
      shifts.shifts = [record({ closedAt: clock.now(), totals, note: 'กะดึก' })];
      const first = await shiftService.review({ shiftId: 'shift-1', staffId: 'owner', note: 'ok' });
      const again = await shiftService.review({ shiftId: 'shift-1', staffId: MANAGER, note: 'x' });
      expect(first).toMatchObject({ reviewedByName: 'owner', note: 'ok' });
      expect(again).toEqual(first);
      expect(shifts.calls.filter((call) => call === 'review')).toHaveLength(1);
    });

    it('keeps the note when the review has none', async () => {
      shifts.shifts = [record({ closedAt: clock.now(), totals, note: 'กะดึก' })];
      expect(await shiftService.review({ shiftId: 'shift-1', staffId: 'owner', note: null })).toMatchObject({ note: 'กะดึก' });
    });

    it('refuses an open shift (409 SHIFT_NOT_CLOSED) and an unknown one (404)', async () => {
      shifts.shifts = [record({})];
      await expect(shiftService.review({ shiftId: 'shift-1', staffId: 'owner', note: null })).rejects.toMatchObject({ code: 'SHIFT_NOT_CLOSED', status: 409 });
      await expect(shiftService.review({ shiftId: 'nope', staffId: 'owner', note: null })).rejects.toMatchObject({ code: 'NOT_FOUND', status: 404 });
    });
  });

  describe('check / un-check', () => {
    beforeEach(() => {
      shifts.shifts = [record({})];
      window.rows = [manual('m-1'), manual('v-1', { confirmedVia: 'slip_verify' })];
    });

    it('ticks under the open-row lock; a repeat keeps the first tick', async () => {
      const first = await checkService.check({ paymentId: 'm-1', staffId: MANAGER, note: 'ตรวจแล้ว' });
      clock.current = new Date('2026-12-09T15:45:00.000Z');
      const repeat = await checkService.check({ paymentId: 'm-1', staffId: MANAGER, note: null });
      expect(first.checked).toEqual({ byName: 'บีม', at: '2026-12-09T15:30:00.000Z', note: 'ตรวจแล้ว' });
      expect(repeat.checked).toEqual(first.checked);
      expect(shifts.calls[0]).toBe('lockOpen');
      expect(shifts.calls.filter((call) => call === 'insertCheck')).toHaveLength(1);
    });

    it('a mapped 23505 is answered from a new transaction that keeps the live tick', async () => {
      shifts.conflictsOnCheck = 1;
      const item = await checkService.check({ paymentId: 'm-1', staffId: MANAGER, note: null });
      expect(item.checked).not.toBeNull();
      expect(shifts.calls.filter((call) => call === 'lockOpen')).toHaveLength(2);
    });

    it('404 for a payment outside the hand-confirmed list; 409 with no open shift', async () => {
      await expect(checkService.check({ paymentId: 'v-1', staffId: MANAGER, note: null })).rejects.toMatchObject({ code: 'NOT_FOUND', status: 404 });
      await expect(checkService.uncheck({ paymentId: 'missing', staffId: MANAGER })).rejects.toMatchObject({ code: 'NOT_FOUND' });
      shifts.shifts = [];
      await expect(checkService.check({ paymentId: 'm-1', staffId: MANAGER, note: null })).rejects.toMatchObject({ code: 'NO_OPEN_SHIFT', status: 409 });
    });

    it('un-tick soft-deletes the live tick and writes one audit UPDATE; a repeat writes nothing', async () => {
      await checkService.check({ paymentId: 'm-1', staffId: MANAGER, note: null });
      const removed = await checkService.uncheck({ paymentId: 'm-1', staffId: MANAGER });
      const again = await checkService.uncheck({ paymentId: 'm-1', staffId: MANAGER });
      expect(removed.checked).toBeNull();
      expect(again.checked).toBeNull();
      expect(shifts.checks).toHaveLength(1);
      expect(shifts.checks[0]?.deletedAt).toEqual(clock.now());
      expect(audits).toEqual([
        {
          entity: 'shift_payment_check',
          entityId: 'check-1',
          action: 'UPDATE',
          changedFields: {
            deletedAt: { from: null, to: clock.now().toISOString() },
            deletedBy: { from: null, to: MANAGER },
          },
        },
      ]);
    });
  });

  describe('reads', () => {
    it('current: live summary, list and open tabs', async () => {
      shifts.shifts = [record({})];
      window.rows = [manual('m-1')];
      const current = await readService.current();
      expect(current.summary).toMatchObject({ transferManual: '600.00', manualUnchecked: 1 });
      expect(current.openTabs).toEqual([{ visitId: 'v-1', tableLabel: 'C4', openedAt: '2026-12-09T11:30:00.000Z' }]);
    });

    it('current: 409 NO_OPEN_SHIFT when none is open', async () => {
      await expect(readService.current()).rejects.toMatchObject({ code: 'NO_OPEN_SHIFT', status: 409 });
    });

    it('detail of a closed shift: snapshot summary; a list that disagrees logs snapshot_drift', async () => {
      const totals = { transferVerified: '0.00', transferManual: '600.00', cash: '0.00', manualCount: 1, manualUnchecked: 1 };
      shifts.shifts = [record({ closedAt: clock.now(), totals, openTabCount: 2 })];
      window.rows = [manual('m-1'), manual('m-late')];
      const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
      const detail = await readService.detail('shift-1');
      expect(detail.summary.transferManual).toBe('600.00');
      expect(detail.handConfirmed).toHaveLength(2);
      expect(detail.openTabCount).toBe(2);
      expect(warn).toHaveBeenCalledWith('shift.snapshot_drift shiftId=shift-1');
    });

    it('list: snapshots for closed shifts and one live read for the open one', async () => {
      const totals = { transferVerified: '0.00', transferManual: '0.00', cash: '80.00', manualCount: 0, manualUnchecked: 0 };
      shifts.shifts = [record({ id: 'old', closedAt: OPENED_AT, totals, openTabCount: 0 }), record({ id: 'now' })];
      window.rows = [manual('c-1', { confirmedVia: 'cash', amount: '50.00' })];
      const list = await readService.list({ from: '2026-12-01', to: '2026-12-31' });
      expect(list.items.map((item) => [item.id, item.summary.cash, item.openTabCount])).toEqual([
        ['now', '50.00', null],
        ['old', '80.00', 0],
      ]);
      expect(window.reads).toBe(1);
    });
  });
});
