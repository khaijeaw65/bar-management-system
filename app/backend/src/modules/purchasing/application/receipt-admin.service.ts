import { Injectable, Logger } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import type { ReceiptListQuery } from '@bar/contracts';
import { DomainException } from '../../../common/domain-exception.js';
import { StockAvailabilityService } from '../../inventory/application/stock-availability.service.js';
import type { StockChange } from '../../inventory/domain/stock-ledger.types.js';
import { IReceiptQuery } from '../domain/ports/receipt.query.port.js';
import { IReceiptRepository } from '../domain/ports/receipt.repository.port.js';
import { InvalidReceiptCursorError } from '../domain/receipt.errors.js';
import type {
  ICancelReceiptCommand,
  ICancelReceiptResult,
  ILockedReceipt,
  IMarkReceiptPaidCommand,
  IReceiptCounts,
  IReceiptHeaderPage,
  IReceiptLineRecord,
  IReceiptListPage,
  IReceiptView,
  IReceiptWithPhotoUrl,
} from '../domain/receipt.types.js';
import { ReceiptCanceller } from './receipt-canceller.service.js';
import { ReceiptPhotoService } from './receipt-photo.service.js';

/**
 * List, mark-paid, and cancel orchestration for receipts (BRIEF-104 P-6, P-7, P-8, P-10).
 * Photo URL signing, logging, and stock availability notifications run outside any DB transaction.
 */
@Injectable()
export class ReceiptAdminService {
  private readonly logger = new Logger(ReceiptAdminService.name);

  public constructor(
    private readonly receiptRepository: IReceiptRepository,
    private readonly receiptQuery: IReceiptQuery,
    private readonly canceller: ReceiptCanceller,
    private readonly photoService: ReceiptPhotoService,
    private readonly stockAvailability: StockAvailabilityService,
  ) {}

  public async list(query: ReceiptListQuery): Promise<IReceiptListPage> {
    const page = await this.loadPage(query);
    const counts = await this.receiptQuery.counts();
    const receipts = await this.attachPageLines(page.headers);
    const items = await this.signPagePhotos(receipts);
    return this.buildListPage(items, page.hasMore, counts);
  }

  public async markPaid(command: IMarkReceiptPaidCommand): Promise<IReceiptWithPhotoUrl> {
    const receipt = await this.markPaidTx(command);
    return await this.signReceipt(receipt);
  }

  public async cancel(command: ICancelReceiptCommand): Promise<IReceiptWithPhotoUrl> {
    const outcome = await this.canceller.cancel(command);
    const signed = await this.signReceipt(outcome.receipt);
    await this.publishCancelSideEffects(outcome);
    return signed;
  }

  private async loadPage(query: ReceiptListQuery): Promise<IReceiptHeaderPage> {
    try {
      return await this.receiptQuery.listPage(query);
    } catch (error) {
      if (error instanceof InvalidReceiptCursorError) {
        throw new DomainException('VALIDATION_ERROR', 'ไม่พบตำแหน่งหน้าข้อมูล', 400);
      }
      throw error;
    }
  }

  private async attachPageLines(headers: readonly IReceiptView[]): Promise<IReceiptView[]> {
    if (headers.length === 0) return [];
    const lines = await this.receiptQuery.findLinesByReceiptIds(headers.map((header) => header.id));
    const linesByReceipt = this.groupLinesByReceipt(lines);
    return headers.map((header) => this.withReceiptLines(header, linesByReceipt.get(header.id) ?? []));
  }

  private withReceiptLines(header: IReceiptView, lines: IReceiptLineRecord[]): IReceiptView {
    return {
      id: header.id,
      clientKey: header.clientKey,
      source: header.source,
      po: header.po,
      supplierId: header.supplierId,
      supplierName: header.supplierName,
      receivedAt: header.receivedAt,
      total: header.total,
      paymentMethod: header.paymentMethod,
      paid: header.paid,
      dueDate: header.dueDate,
      paidAt: header.paidAt,
      cancelledAt: header.cancelledAt,
      photoKey: header.photoKey,
      lines,
      createdAt: header.createdAt,
    };
  }

  private groupLinesByReceipt(lines: readonly IReceiptLineRecord[]): Map<string, IReceiptLineRecord[]> {
    const grouped = new Map<string, IReceiptLineRecord[]>();
    for (const line of lines) {
      const bucket = grouped.get(line.receiptId) ?? [];
      bucket.push(line);
      grouped.set(line.receiptId, bucket);
    }
    return grouped;
  }

  private async signPagePhotos(receipts: readonly IReceiptView[]): Promise<IReceiptWithPhotoUrl[]> {
    return await Promise.all(receipts.map((receipt) => this.signReceipt(receipt)));
  }

  private buildListPage(
    items: IReceiptWithPhotoUrl[],
    hasMore: boolean,
    counts: IReceiptCounts,
  ): IReceiptListPage {
    return { items, nextCursor: this.nextCursorOf(items, hasMore), counts };
  }

  private nextCursorOf(items: readonly IReceiptWithPhotoUrl[], hasMore: boolean): string | null {
    if (!hasMore) return null;
    const last = items.at(-1);
    if (!last) throw new Error('page.hasMore without a last receipt');
    return last.receipt.id;
  }

  @Transactional()
  private async markPaidTx(command: IMarkReceiptPaidCommand): Promise<IReceiptView> {
    const locked = await this.requireLockedReceipt(command.receiptId);
    if (locked.cancelledAt !== null) {
      throw new DomainException('CONFLICT', 'ใบรับนี้ยกเลิกแล้ว', 409);
    }
    if (locked.paid) return await this.requireReceiptView(command.receiptId);
    const paidAt = this.resolvePaidAt(command.input.paidAt);
    await this.receiptRepository.savePaid(command.receiptId, paidAt);
    return await this.requireReceiptView(command.receiptId);
  }

  private async requireLockedReceipt(id: string): Promise<ILockedReceipt> {
    const locked = await this.receiptRepository.lockById(id);
    if (!locked) throw new DomainException('NOT_FOUND', 'ไม่พบใบรับสินค้า', 404);
    return locked;
  }

  private async requireReceiptView(id: string): Promise<IReceiptView> {
    const view = await this.receiptRepository.findById(id);
    if (!view) throw new Error(`Receipt ${id} missing after lock`);
    return view;
  }

  private resolvePaidAt(inputPaidAt: string | undefined): Date {
    const now = new Date();
    if (!inputPaidAt) return now;
    const parsed = new Date(inputPaidAt);
    if (parsed.getTime() > now.getTime()) {
      throw new DomainException('VALIDATION_ERROR', 'วันที่ชำระต้องไม่เกินเวลาปัจจุบัน', 400);
    }
    return parsed;
  }

  private async signReceipt(receipt: IReceiptView): Promise<IReceiptWithPhotoUrl> {
    const photoUrl = await this.photoService.signReadUrl(receipt.photoKey);
    return { receipt, photoUrl };
  }

  private async publishCancelSideEffects(outcome: ICancelReceiptResult): Promise<void> {
    if (outcome.replayed) return;
    this.logCancelled(outcome);
    await this.notifyStockSafely(outcome.receipt.id, outcome.change);
  }

  private logCancelled(outcome: ICancelReceiptResult): void {
    const payload = { receiptId: outcome.receipt.id, lineCount: outcome.lineCount };
    this.logger.log(`receipt.cancelled ${JSON.stringify(payload)}`);
  }

  private async notifyStockSafely(receiptId: string, change: StockChange): Promise<void> {
    try {
      await this.stockAvailability.notifyStockChanged(change);
    } catch {
      this.logger.warn(`receipt.notify_failed ${JSON.stringify({ receiptId })}`);
    }
  }
}
