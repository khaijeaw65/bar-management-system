import { Logger } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { DomainException } from '../../../common/domain-exception.js';
import { RestockRequestService } from '../../inventory/application/restock-request.service.js';
import type { IRestockRequestInput, IRestockRequestResult } from '../../inventory/domain/restock-request.types.js';
import { IShiftRepository } from '../domain/ports/shift.repository.port.js';
import type { IShiftRecord } from '../domain/shift.types.js';
import { ShiftRestockService } from './shift-restock.service.js';

const ITEM_A = '00000000-0000-4000-8000-000000000301';
const ITEM_B = '00000000-0000-4000-8000-000000000302';

function shift(openedAt: string, businessDate: string): IShiftRecord {
  return {
    id: 'shift-1',
    businessDate,
    windowStart: new Date(openedAt),
    openedAt: new Date(openedAt),
    openedByName: 'บีม',
    closedAt: null,
    closedByName: null,
    reviewedAt: null,
    reviewedByName: null,
    note: null,
    totals: null,
    openTabCount: null,
  };
}

describe('ShiftRestockService', () => {
  let calls: string[];
  let requests: IRestockRequestInput[];
  let open: IShiftRecord | null;
  let service: ShiftRestockService;

  beforeAll(() => {
    new TransactionHost({
      wrapWithTransaction: async (_options: unknown, fn: () => Promise<unknown>) => {
        calls.push('begin');
        const result = await fn();
        calls.push('commit');
        return result;
      },
      getFallbackInstance: () => ({}),
    } as never);
  });

  beforeEach(() => {
    calls = [];
    requests = [];
    open = shift('2026-12-09T11:00:00.000Z', '2026-12-09');
    const shifts: IShiftRepository = Object.create(IShiftRepository.prototype);
    shifts.lockOpen = async () => {
      calls.push('lockOpen');
      return open;
    };
    const restock: RestockRequestService = Object.create(RestockRequestService.prototype);
    restock.requestRestock = async (input: IRestockRequestInput): Promise<IRestockRequestResult> => {
      calls.push('requestRestock');
      requests.push(input);
      return { requested: [ITEM_A], alreadyRequested: [ITEM_B] };
    };
    service = new ShiftRestockService(shifts, restock);
    vi.spyOn(Logger.prototype, 'log').mockImplementation((message: unknown) => {
      calls.push(`log ${String(message)}`);
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('locks the open shift, then requests with the shift note, then logs after commit', async () => {
    const result = await service.send([ITEM_A, ITEM_B]);

    expect(result).toEqual({ requested: [ITEM_A], alreadyRequested: [ITEM_B] });
    expect(requests).toEqual([{ itemIds: [ITEM_A, ITEM_B], note: 'ปิดกะ 18:00 · 9 ธ.ค.' }]);
    expect(calls).toEqual([
      'begin',
      'lockOpen',
      'requestRestock',
      'commit',
      'log shift.restock_requested shiftId=shift-1 requested=1 alreadyRequested=1',
    ]);
  });

  it('pads hour and minute and reads the day and month from the business date', async () => {
    open = shift('2027-01-02T02:05:00.000Z', '2027-01-01');

    await service.send([ITEM_A]);

    expect(requests[0]?.note).toBe('ปิดกะ 09:05 · 1 ม.ค.');
  });

  it('no open shift → 409 NO_OPEN_SHIFT, nothing requested, nothing logged', async () => {
    open = null;

    const error = await service.send([ITEM_A]).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(DomainException);
    expect(error).toMatchObject({ code: 'NO_OPEN_SHIFT', message: 'ไม่มีกะที่เปิดอยู่' });
    expect(requests).toEqual([]);
    expect(calls).toEqual(['begin', 'lockOpen']);
  });
});
