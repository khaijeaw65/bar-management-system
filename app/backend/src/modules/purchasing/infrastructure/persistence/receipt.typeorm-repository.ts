import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import type { Repository } from 'typeorm';
import { IReceiptRepository } from '../../domain/ports/receipt.repository.port.js';
import { ReceiptKeyTakenError } from '../../domain/receipt.errors.js';
import type {
  IReceiptInsertInput,
  IReceiptLineInsert,
  IReceiptLineRecord,
  IReceiptPoSummary,
  IReceiptView,
} from '../../domain/receipt.types.js';
import {
  FIND_RECEIPT_BY_CLIENT_KEY_SQL,
  FIND_RECEIPT_BY_ID_SQL,
  isReceiptClientKeyCollision,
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

  public async insert(input: IReceiptInsertInput): Promise<void> {
    await this.insertHeader(input);
    await this.insertLines(input.id, input.lines);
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
    return {
      id: header.id,
      clientKey: header.clientKey,
      source: header.source,
      po: this.toPoSummary(header),
      supplierId: header.supplierId,
      supplierName: header.supplierName,
      receivedAt: this.toDate(header.receivedAt),
      total: header.total,
      paymentMethod: header.paymentMethod,
      paid: header.paid,
      dueDate: header.dueDate,
      paidAt: header.paidAt !== null ? this.toDate(header.paidAt) : null,
      photoKey: header.photoKey,
      lines: lineRows.map((line) => this.toLineRecord(line)),
      createdAt: this.toDate(header.createdAt),
    };
  }

  private toPoSummary(header: IReceiptHeaderRow): IReceiptPoSummary | null {
    if (header.poId === null) return null;
    if (header.poNo === null || header.poStatus === null) {
      throw new Error(`Receipt ${header.id} references missing PO ${header.poId}`);
    }
    return {
      id: header.poId,
      poNo: header.poNo,
      status: header.poStatus,
    };
  }

  private toLineRecord(row: StockReceiptLineEntity): IReceiptLineRecord {
    return {
      id: row.id,
      receiptId: row.receiptId,
      lineNo: row.lineNo,
      inventoryItemId: row.inventoryItemId,
      description: row.description,
      qtyPurchaseUnits: row.qtyPurchaseUnits,
      qtyBaseUnits: row.qtyBaseUnits,
      lineTotal: row.lineTotal,
      unitCostBase: row.unitCostBase,
      isExpense: row.isExpense,
      overOrdered: row.overOrdered,
    };
  }

  private toDate(value: Date | string): Date {
    return value instanceof Date ? value : new Date(value);
  }

  private receipts(): Repository<StockReceiptEntity> {
    return this.txHost.tx.getRepository(StockReceiptEntity);
  }

  private lines(): Repository<StockReceiptLineEntity> {
    return this.txHost.tx.getRepository(StockReceiptLineEntity);
  }
}
