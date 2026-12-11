import { Injectable } from '@nestjs/common';
import {
  UuidSchema,
  type InventoryTransaction,
  type InventoryTransactionList,
  type InventoryTransactionQuery,
} from '@bar/contracts';
import { DomainException } from '../../../common/domain-exception.js';
import { IStockHistoryRepository } from '../domain/ports/stock-history.repository.port.js';
import type { IHistoryPageQuery, IHistoryRow } from '../domain/stock-loss.types.js';
import { StaffNamesService } from './staff-names.service.js';

const PAGE_SIZE = 50;

/** Stock history (BRIEF-094 P-9): newest first, 50 a page; the cursor is base64url of the last row's id. */
@Injectable()
export class StockHistoryQuery {
  public constructor(
    private readonly stockHistoryRepository: IStockHistoryRepository,
    private readonly staffNames: StaffNamesService,
  ) {}

  public async page(query: InventoryTransactionQuery): Promise<InventoryTransactionList> {
    const cursorId = await this.decodeCursor(query.cursor);
    const rows = await this.stockHistoryRepository.page(this.buildPageQuery(query, cursorId));
    return await this.toPage(rows);
  }

  // An unknown or malformed cursor is a 400, never an empty page.
  private async decodeCursor(cursor: string | undefined): Promise<string | null> {
    if (cursor === undefined) return null;
    const parsed = UuidSchema.safeParse(Buffer.from(cursor, 'base64url').toString('utf8'));
    if (parsed.success && (await this.stockHistoryRepository.exists(parsed.data))) return parsed.data;
    throw new DomainException('VALIDATION_ERROR', 'cursor ไม่ถูกต้อง', 400);
  }

  // One row past the page tells whether there is a next page (NEST-44).
  private buildPageQuery(query: InventoryTransactionQuery, cursorId: string | null): IHistoryPageQuery {
    return {
      inventoryItemId: query.itemId ?? null,
      txType: query.type ?? null,
      cursorId,
      limit: PAGE_SIZE + 1,
    };
  }

  private async toPage(rows: readonly IHistoryRow[]): Promise<InventoryTransactionList> {
    const items = rows.slice(0, PAGE_SIZE);
    const names = await this.staffNames.namesOf(items.map((row) => row.createdBy));
    const last = items.at(-1);
    const nextCursor = rows.length > PAGE_SIZE && last ? Buffer.from(last.id, 'utf8').toString('base64url') : null;
    return { items: items.map((row) => this.toResponse(row, names)), nextCursor };
  }

  private toResponse(row: IHistoryRow, names: Map<string, string | null>): InventoryTransaction {
    return {
      id: row.id,
      inventoryItemId: row.inventoryItemId,
      itemName: row.itemName,
      txType: row.txType,
      deltaQuantity: row.deltaQuantity,
      reason: row.reason,
      note: row.notes,
      unitCostSnapshot: row.unitCostSnapshot,
      referenceType: row.referenceType,
      referenceId: row.referenceId,
      createdBy: row.createdBy === null ? null : { staffId: row.createdBy, displayName: this.nameOf(names, row.createdBy) },
      createdAt: row.createdAt.toISOString(),
    };
  }

  private nameOf(names: Map<string, string | null>, staffId: string): string | null {
    const name = names.get(staffId);
    return name === undefined ? null : name;
  }
}
