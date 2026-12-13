import { DomainException } from '../../../common/domain-exception.js';
import { IRestockRequestRepository } from '../domain/ports/restock-request.repository.port.js';
import type { IRestockRequestInput } from '../domain/restock-request.types.js';
import { RestockRequestService } from './restock-request.service.js';

const ITEM_1 = '00000000-0000-4000-8000-000000000301';
const ITEM_2 = '00000000-0000-4000-8000-000000000302';
const ITEM_3 = '00000000-0000-4000-8000-000000000303';
const ARCHIVED = '00000000-0000-4000-8000-000000000304';
const NOTE = 'ปิดกะ 18:00 · 9 ธ.ค.';

/** In-memory stand-in: active items, open requests, and the order of every call. */
class FakeRestockRequestRepository extends IRestockRequestRepository {
  public readonly calls: string[] = [];
  public readonly inserted: IRestockRequestInput[] = [];

  public constructor(
    private readonly activeIds: ReadonlySet<string>,
    private readonly openIds: ReadonlySet<string>,
  ) {
    super();
  }

  public async fulfilOpenFor(): Promise<void> {
    this.calls.push('fulfil');
  }

  public async lockActiveItems(itemIds: readonly string[]): Promise<string[]> {
    this.calls.push('lock');
    return itemIds.filter((id) => this.activeIds.has(id)).sort();
  }

  public async findOpenItemIds(itemIds: readonly string[]): Promise<string[]> {
    this.calls.push('open');
    return itemIds.filter((id) => this.openIds.has(id));
  }

  public async insertPending(requests: IRestockRequestInput): Promise<void> {
    this.calls.push('insert');
    this.inserted.push({ itemIds: [...requests.itemIds], note: requests.note });
  }
}

describe('RestockRequestService', () => {
  const active = new Set([ITEM_1, ITEM_2, ITEM_3]);

  it('skips items with an open request and answers in itemIds order', async () => {
    const repository = new FakeRestockRequestRepository(active, new Set([ITEM_2]));
    const service = new RestockRequestService(repository);

    const result = await service.requestRestock({ itemIds: [ITEM_3, ITEM_2, ITEM_1], note: NOTE });

    expect(result).toEqual({ requested: [ITEM_3, ITEM_1], alreadyRequested: [ITEM_2] });
    expect(repository.calls).toEqual(['lock', 'open', 'insert']);
  });

  it('inserts the new rows in id order with the note', async () => {
    const repository = new FakeRestockRequestRepository(active, new Set());
    const service = new RestockRequestService(repository);

    await service.requestRestock({ itemIds: [ITEM_3, ITEM_1, ITEM_2], note: NOTE });

    expect(repository.inserted).toEqual([{ itemIds: [ITEM_1, ITEM_2, ITEM_3], note: NOTE }]);
  });

  it('inserts nothing new when every item is already requested', async () => {
    const repository = new FakeRestockRequestRepository(active, new Set([ITEM_1, ITEM_2]));
    const service = new RestockRequestService(repository);

    const result = await service.requestRestock({ itemIds: [ITEM_2, ITEM_1], note: NOTE });

    expect(result).toEqual({ requested: [], alreadyRequested: [ITEM_2, ITEM_1] });
    expect(repository.inserted).toEqual([{ itemIds: [], note: NOTE }]);
  });

  it.each([
    ['an archived item', ARCHIVED],
    ['an unknown item', '00000000-0000-4000-8000-000000000399'],
  ])('throws 404 NOT_FOUND for %s and writes nothing', async (_label, missingId) => {
    const repository = new FakeRestockRequestRepository(active, new Set());
    const service = new RestockRequestService(repository);

    const error = await service.requestRestock({ itemIds: [ITEM_1, missingId], note: NOTE }).catch((caught) => caught);

    expect(error).toBeInstanceOf(DomainException);
    expect(error).toMatchObject({ code: 'NOT_FOUND', message: 'ไม่พบรายการสต็อก' });
    expect((error as DomainException).getStatus()).toBe(404);
    expect(repository.calls).toEqual(['lock']);
  });
});
