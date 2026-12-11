import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import type { Repository } from 'typeorm';
import { IReceiptRepository } from '../../domain/ports/receipt.repository.port.js';
import { ReceiptKeyTakenError } from '../../domain/receipt.errors.js';
import type {
  ILockedReceipt,
  IReceiptInsertInput,
  IReceiptLineInsert,
  IReceiptView,
} from '../../domain/receipt.types.js';
import {
  FIND_RECEIPT_BY_CLIENT_KEY_SQL,
  FIND_RECEIPT_BY_ID_SQL,
  HAS_LATER_ACTIVE_RECEIPT_SQL,
  isReceiptClientKeyCollision,
  toReceiptLineRecord,
  toReceiptView,
  type IReceiptHeaderRow,
} from './receipt.sql.js';
import { StockReceiptLineEntity } from './stock-receipt-line.entity.js';
import { StockReceiptEntity } from './stock-receipt.entity.js';

@Injectable()
export class ReceiptTypeormRepository implements IReceiptRepository {
  public constructor(private readonly txHost: TransactionHost<TransactionalAdapterTypeOrm>) {}

  public async findByClientKey(clientKey: string): Promise<IReceiptView | null> {
    const rows: IReceiptHeaderRow[] = await this.txHost.tx.query(FIND_RECEIPT_BY_CLIENT_KEY_SQL, [clientKey]);
    const header = rows[0];
    if (!header) return null;
    return await this.attachLines(header);
  }

  public async findById(id: string): Promise<IReceiptView | null> {
    const rows: IReceiptHeaderRow[] = await this.txHost.tx.query(FIND_RECEIPT_BY_ID_SQL, [id]);
    const header = rows[0];
    if (!header) return null;
    return await this.attachLines(header);
  }

  public async lockById(id: string): Promise<ILockedReceipt | null> {
    // Header row only; Postgres rejects FOR UPDATE with joins (BRIEF-104 §4).
    const row = await this.receipts().findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
    return row ? this.toLockedReceipt(row) : null;
  }

  public async insert(input: IReceiptInsertInput): Promise<void> {
    await this.insertHeader(input);
    await this.insertLines(input.id, input.lines);
  }

  public async savePaid(id: string, paidAt: Date): Promise<void> {
    const row = await this.receipts().findOneOrFail({ where: { id } });
    row.paid = true;
    row.paidAt = paidAt;
    await this.receipts().save(row);
  }

  public async saveCancelled(id: string, cancelledAt: Date, cancelledBy: string): Promise<void> {
    const row = await this.receipts().findOneOrFail({ where: { id } });
    row.cancelledAt = cancelledAt;
    row.cancelledBy = cancelledBy;
    await this.receipts().save(row);
  }

  public async hasLaterActiveFor(receiptId: string, itemIds: readonly string[]): Promise<boolean> {
    if (itemIds.length === 0) return false;
    const rows: Array<{ blocked: boolean }> = await this.txHost.tx.query(HAS_LATER_ACTIVE_RECEIPT_SQL, [
      receiptId,
      [...itemIds],
    ]);
    return Boolean(rows[0]?.blocked);
  }

  private async insertHeader(input: IReceiptInsertInput): Promise<void> {
    const entity = this.receipts().create({
      id: input.id,
      clientKey: input.clientKey,
      source: input.source,
      poId: input.poId,
      supplierId: input.supplierId,
      receivedAt: input.receivedAt,
      total: input.total,
      paymentMethod: input.paymentMethod,
      paid: input.paid,
      dueDate: input.dueDate,
      paidAt: input.paidAt,
      photoKey: input.photoKey,
      cancelledAt: null,
      cancelledBy: null,
    });
    try {
      await this.receipts().save(entity);
    } catch (error) {
      if (isReceiptClientKeyCollision(error)) {
        throw new ReceiptKeyTakenError(input.clientKey);
      }
      throw error;
    }
  }

  private async insertLines(receiptId: string, lines: readonly IReceiptLineInsert[]): Promise<void> {
    const entities = lines.map((line, index) =>
      this.lines().create({
        receiptId,
        lineNo: index + 1,
        inventoryItemId: line.inventoryItemId,
        description: line.description,
        qtyPurchaseUnits: line.qtyPurchaseUnits,
        qtyBaseUnits: line.qtyBaseUnits,
        lineTotal: line.lineTotal,
        unitCostBase: line.unitCostBase,
        isExpense: line.isExpense,
        overOrdered: line.overOrdered,
      }),
    );
    await this.lines().save(entities);
  }

  private async attachLines(header: IReceiptHeaderRow): Promise<IReceiptView> {
    const lineRows = await this.lines().find({
      where: { receiptId: header.id },
      order: { lineNo: 'ASC' },
    });
    return toReceiptView(
      header,
      lineRows.map((line) => toReceiptLineRecord(line)),
    );
  }

  private toLockedReceipt(row: StockReceiptEntity): ILockedReceipt {
    return {
      id: row.id,
      poId: row.poId,
      paid: row.paid,
      paidAt: row.paidAt,
      cancelledAt: row.cancelledAt,
    };
  }

  private receipts(): Repository<StockReceiptEntity> {
    return this.txHost.tx.getRepository(StockReceiptEntity);
  }

  private lines(): Repository<StockReceiptLineEntity> {
    return this.txHost.tx.getRepository(StockReceiptLineEntity);
  }
}
