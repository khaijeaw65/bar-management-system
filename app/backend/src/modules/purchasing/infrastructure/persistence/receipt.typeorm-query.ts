import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import type { ReceiptListQuery } from '@bar/contracts';
import { In, type Repository } from 'typeorm';
import { IReceiptQuery } from '../../domain/ports/receipt.query.port.js';
import { InvalidReceiptCursorError } from '../../domain/receipt.errors.js';
import type { IReceiptCounts, IReceiptHeaderPage, IReceiptLineRecord } from '../../domain/receipt.types.js';
import {
  buildReceiptListSql,
  RECEIPT_COUNTS_SQL,
  toReceiptLineRecord,
  toReceiptView,
  type IReceiptHeaderRow,
} from './receipt.sql.js';
import { StockReceiptLineEntity } from './stock-receipt-line.entity.js';
import { StockReceiptEntity } from './stock-receipt.entity.js';

@Injectable()
export class ReceiptTypeormQuery implements IReceiptQuery {
  public constructor(private readonly txHost: TransactionHost<TransactionalAdapterTypeOrm>) {}

  public async listPage(query: ReceiptListQuery): Promise<IReceiptHeaderPage> {
    if (query.cursor) {
      await this.verifyCursorExists(query.cursor);
    }
    const { sql, params } = buildReceiptListSql(query);
    const rows: IReceiptHeaderRow[] = await this.txHost.tx.query(sql, params);
    return {
      headers: rows.slice(0, query.limit).map((header) => toReceiptView(header, [])),
      hasMore: rows.length > query.limit,
    };
  }

  public async findLinesByReceiptIds(receiptIds: readonly string[]): Promise<IReceiptLineRecord[]> {
    if (receiptIds.length === 0) return [];
    const rows = await this.lines().find({
      where: { receiptId: In([...receiptIds]) },
      order: { receiptId: 'ASC', lineNo: 'ASC' },
    });
    return rows.map((row) => toReceiptLineRecord(row));
  }

  public async counts(): Promise<IReceiptCounts> {
    const rows: IReceiptCounts[] = await this.txHost.tx.query(RECEIPT_COUNTS_SQL);
    const row = rows[0];
    if (!row) return { all: 0, unpaid: 0, overdue: 0 };
    return {
      all: Number(row.all),
      unpaid: Number(row.unpaid),
      overdue: Number(row.overdue),
    };
  }

  private async verifyCursorExists(cursorId: string): Promise<void> {
    const exists = await this.receipts().exists({ where: { id: cursorId } });
    if (!exists) throw new InvalidReceiptCursorError();
  }

  private receipts(): Repository<StockReceiptEntity> {
    return this.txHost.tx.getRepository(StockReceiptEntity);
  }

  private lines(): Repository<StockReceiptLineEntity> {
    return this.txHost.tx.getRepository(StockReceiptLineEntity);
  }
}
