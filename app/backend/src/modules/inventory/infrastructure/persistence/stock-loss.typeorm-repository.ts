import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import { IStockLossRepository } from '../../domain/ports/stock-loss.repository.port.js';
import type { IVenueLossRules } from '../../domain/stock-loss.types.js';
import { VENUE_LOSS_RULES_SQL } from './stock-loss.sql.js';

@Injectable()
export class StockLossTypeormRepository implements IStockLossRepository {
  public constructor(private readonly txHost: TransactionHost<TransactionalAdapterTypeOrm>) {}

  public async readVenueRules(): Promise<IVenueLossRules | null> {
    const rows: IVenueLossRules[] = await this.txHost.tx.query(VENUE_LOSS_RULES_SQL);
    const venue = rows[0];
    if (!venue) return null;
    return { lossThresholdPct: venue.lossThresholdPct, businessDayCutoff: venue.businessDayCutoff };
  }
}
