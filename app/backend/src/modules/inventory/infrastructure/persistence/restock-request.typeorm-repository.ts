import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import { In, type Repository } from 'typeorm';
import { readText } from '../../../../common/persistence/row-values.js';
import { IRestockRequestRepository } from '../../domain/ports/restock-request.repository.port.js';
import type { IRestockRequestInput } from '../../domain/restock-request.types.js';
import { RestockRequestEntity } from './restock-request.entity.js';

const OPEN_STATUSES = ['pending', 'acknowledged'];
const FULFILLED_STATUS = 'fulfilled';
const PENDING_STATUS = 'pending';

// BRIEF-128 P-3 step 1: same id order and lock as reorder / stock writes, so a checklist never crosses them.
const LOCK_ACTIVE_ITEMS_SQL = `
  SELECT id FROM inventory_item
  WHERE id = ANY($1::uuid[]) AND is_active = TRUE
  ORDER BY id
  FOR KEY SHARE
`;

@Injectable()
export class RestockRequestTypeormRepository implements IRestockRequestRepository {
  public constructor(private readonly txHost: TransactionHost<TransactionalAdapterTypeOrm>) {}

  public async fulfilOpenFor(itemIds: readonly string[]): Promise<void> {
    if (itemIds.length === 0) return;
    const rows = await this.requests().find({
      where: { inventoryItemId: In([...itemIds]), status: In(OPEN_STATUSES) },
    });
    if (rows.length === 0) return;
    for (const row of rows) row.status = FULFILLED_STATUS;
    await this.requests().save(rows);
  }

  public async lockActiveItems(itemIds: readonly string[]): Promise<string[]> {
    const rows: Array<{ id: unknown }> = await this.txHost.tx.query(LOCK_ACTIVE_ITEMS_SQL, [[...itemIds]]);
    return rows.map((row) => readText(row.id));
  }

  public async findOpenItemIds(itemIds: readonly string[]): Promise<string[]> {
    if (itemIds.length === 0) return [];
    const rows = await this.requests().find({
      select: { inventoryItemId: true },
      where: { inventoryItemId: In([...itemIds]), status: In(OPEN_STATUSES) },
    });
    return [...new Set(rows.map((row) => row.inventoryItemId))];
  }

  public async insertPending(requests: IRestockRequestInput): Promise<void> {
    if (requests.itemIds.length === 0) return;
    const rows = requests.itemIds.map((itemId) =>
      this.requests().create({ inventoryItemId: itemId, notes: requests.note, status: PENDING_STATUS }),
    );
    await this.requests().save(rows);
  }

  private requests(): Repository<RestockRequestEntity> {
    return this.txHost.tx.getRepository(RestockRequestEntity);
  }
}
