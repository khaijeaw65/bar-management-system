import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import { In, type Repository } from 'typeorm';
import { IRestockRequestRepository } from '../../domain/ports/restock-request.repository.port.js';
import { RestockRequestEntity } from './restock-request.entity.js';

const OPEN_STATUSES = ['pending', 'acknowledged'];
const FULFILLED_STATUS = 'fulfilled';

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

  private requests(): Repository<RestockRequestEntity> {
    return this.txHost.tx.getRepository(RestockRequestEntity);
  }
}
