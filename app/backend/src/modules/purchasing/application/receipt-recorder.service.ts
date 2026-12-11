import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import type { CreateReceipt, ReceiptLineInput } from '@bar/contracts';
import { DomainException } from '../../../common/domain-exception.js';
import { StockReceiveService } from '../../inventory/application/stock-receive.service.js';
import type { IStockReceiveLine, StockChange } from '../../inventory/domain/stock-ledger.types.js';
import { IPoItemReader } from '../domain/ports/po-item.reader.port.js';
import { IPurchaseOrderRepository } from '../domain/ports/purchase-order.repository.port.js';
import { IReceiptRepository } from '../domain/ports/receipt.repository.port.js';
import { ISupplierRepository } from '../domain/ports/supplier.repository.port.js';
import type { IPoItemInfo, IPurchaseOrderLineRecord, IPurchaseOrderRecord } from '../domain/purchasing.types.js';
import { computeReceiptLinesAndTotal, resolveReceivedPoStatus } from '../domain/receipt-math.js';
import type {
  IComputedReceiptLines,
  IReceiptInsertInput,
  IReceiptValidatedTarget,
  IReceiptView,
  IRecordReceiptCommand,
  IRecordReceiptResult,
} from '../domain/receipt.types.js';

const EMPTY_CHANGE: StockChange = { crossings: [] };

/**
 * Transactional core of POST /purchasing/receipts (BRIEF-098 P-9, P-15).
 * Lock order: PO (if source='po') → items in id order (P-4a) → inserts → stock receive → PO status.
 */
@Injectable()
export class ReceiptRecorder {
  public constructor(
    private readonly receiptRepository: IReceiptRepository,
    private readonly poRepository: IPurchaseOrderRepository,
    private readonly itemReader: IPoItemReader,
    private readonly supplierRepository: ISupplierRepository,
    private readonly stockReceive: StockReceiveService,
  ) {}

  @Transactional()
  public async record(command: IRecordReceiptCommand): Promise<IRecordReceiptResult> {
    const lockedPo = await this.acquireFirstLock(command.input);
    const existing = await this.receiptRepository.findByClientKey(command.input.clientKey);
    return await this.replayOrWrite(command, lockedPo, existing);
  }

  private async replayOrWrite(
    command: IRecordReceiptCommand,
    lockedPo: IPurchaseOrderRecord | null,
    existing: IReceiptView | null,
  ): Promise<IRecordReceiptResult> {
    if (existing) return this.buildReplayResult(existing, command.input);
    return await this.writeNewReceipt(command, lockedPo);
  }

  private async writeNewReceipt(
    command: IRecordReceiptCommand,
    lockedPo: IPurchaseOrderRecord | null,
  ): Promise<IRecordReceiptResult> {
    const target = await this.validateAndLockRest(command.input, lockedPo);
    const computed = this.requireComputedLines(command.input.lines, target);
    const receivedAt = new Date();
    await this.receiptRepository.insert(this.buildInsertInput(command, { target, computed, receivedAt }));
    const change = await this.applyStockIfNeeded(command, computed.stockLines);
    await this.closePoIfNeeded(target, command.input.lines, receivedAt);
    const receipt = await this.rereadReceipt(command.id);
    return { receipt, replayed: false, change };
  }

  // P-9 step 1: take the first lock before re-reading clientKey so concurrent retries replay cleanly.
  private async acquireFirstLock(input: CreateReceipt): Promise<IPurchaseOrderRecord | null> {
    if (input.source === 'po') {
      if (!input.poId) throw new DomainException('VALIDATION_ERROR', 'กรุณาระบุใบสั่งซื้อ', 400);
      return await this.poRepository.lockById(input.poId);
    }
    await this.stockReceive.lockItems(this.requestItemIds(input.lines));
    return null;
  }

  private buildReplayResult(existing: IReceiptView, input: CreateReceipt): IRecordReceiptResult {
    const sameSource = existing.source === input.source;
    const sameTarget =
      input.source === 'po'
        ? (existing.po?.id ?? null) === input.poId
        : existing.supplierId === input.supplierId;
    if (!sameSource || !sameTarget) {
      throw new DomainException('IDEMPOTENCY_KEY_REUSED', 'รหัสคำขอนี้ใช้กับรายการอื่นแล้ว', 409);
    }
    return { receipt: existing, replayed: true, change: EMPTY_CHANGE };
  }

  private async validateAndLockRest(
    input: CreateReceipt,
    lockedPo: IPurchaseOrderRecord | null,
  ): Promise<IReceiptValidatedTarget> {
    if (input.source === 'po') return await this.validatePoTarget(input, lockedPo);
    return await this.validateCashBuyTarget(input);
  }

  private async validatePoTarget(
    input: CreateReceipt,
    lockedPo: IPurchaseOrderRecord | null,
  ): Promise<IReceiptValidatedTarget> {
    if (!lockedPo) throw new DomainException('VALIDATION_ERROR', 'ไม่พบใบสั่งซื้อที่ระบุ', 400);
    if (lockedPo.status !== 'draft' && lockedPo.status !== 'sent') {
      throw new DomainException('PO_NOT_OPEN', 'ใบสั่งซื้อนี้ปิดแล้ว', 409);
    }
    const poLines = await this.poRepository.findLines(lockedPo.id);
    const poLinesByItemId = new Map(poLines.map((line) => [line.inventoryItemId, line]));
    this.verifyLinesBelongToPo(input.lines, poLinesByItemId);
    const itemIds = this.requestItemIds(input.lines);
    await this.stockReceive.lockItems(itemIds);
    const itemsById = await this.requireActiveItems(itemIds);
    return { po: lockedPo, poLinesByItemId, supplierId: lockedPo.supplierId, itemsById };
  }

  private async validateCashBuyTarget(input: CreateReceipt): Promise<IReceiptValidatedTarget> {
    await this.verifyActiveSupplierIfSet(input.supplierId);
    const itemsById = await this.requireActiveItems(this.requestItemIds(input.lines));
    return { po: null, poLinesByItemId: new Map(), supplierId: input.supplierId, itemsById };
  }

  private verifyLinesBelongToPo(
    lines: readonly ReceiptLineInput[],
    poLinesByItemId: ReadonlyMap<string, IPurchaseOrderLineRecord>,
  ): void {
    for (const line of lines) {
      if (line.inventoryItemId === null || !poLinesByItemId.has(line.inventoryItemId)) {
        throw new DomainException('VALIDATION_ERROR', 'รายการที่รับต้องอยู่ในใบสั่งซื้อที่ระบุ', 400);
      }
    }
  }

  private async verifyActiveSupplierIfSet(supplierId: string | null): Promise<void> {
    if (supplierId === null) return;
    const supplier = await this.supplierRepository.findById(supplierId);
    if (!supplier || !supplier.isActive) {
      throw new DomainException('VALIDATION_ERROR', 'ผู้ขายไม่พบหรือปิดใช้งานแล้ว', 400);
    }
  }

  private async requireActiveItems(itemIds: readonly string[]): Promise<Map<string, IPoItemInfo>> {
    if (itemIds.length === 0) return new Map();
    const rows = await this.itemReader.findByIds(itemIds);
    const byId = new Map(rows.map((row) => [row.id, row]));
    for (const id of itemIds) {
      const item = byId.get(id);
      if (!item || !item.isActive) {
        throw new DomainException('VALIDATION_ERROR', 'สินค้าไม่พบหรือปิดใช้งานแล้ว', 400);
      }
    }
    return byId;
  }

  private requireComputedLines(
    lines: readonly ReceiptLineInput[],
    target: IReceiptValidatedTarget,
  ): IComputedReceiptLines {
    const result = computeReceiptLinesAndTotal(lines, target);
    if (!result.ok) throw new DomainException('VALIDATION_ERROR', result.message, 400);
    return result.computed;
  }

  private buildInsertInput(
    command: IRecordReceiptCommand,
    built: { target: IReceiptValidatedTarget; computed: IComputedReceiptLines; receivedAt: Date },
  ): IReceiptInsertInput {
    return {
      id: command.id,
      clientKey: command.input.clientKey,
      source: command.input.source,
      poId: command.input.poId,
      supplierId: built.target.supplierId,
      receivedAt: built.receivedAt,
      total: built.computed.total,
      paymentMethod: command.input.paymentMethod,
      paid: command.input.paid,
      dueDate: command.input.dueDate,
      paidAt: command.input.paid ? built.receivedAt : null,
      photoKey: command.photoKey,
      lines: built.computed.insertLines,
    };
  }

  // P-7: when no A/B line is left, receive() is not called.
  private async applyStockIfNeeded(
    command: IRecordReceiptCommand,
    stockLines: readonly IStockReceiveLine[],
  ): Promise<StockChange> {
    if (stockLines.length === 0) return EMPTY_CHANGE;
    return await this.stockReceive.receive({
      receiptId: command.id,
      actorId: command.actorId,
      lines: stockLines,
    });
  }

  private async closePoIfNeeded(
    target: IReceiptValidatedTarget,
    lines: readonly ReceiptLineInput[],
    receivedAt: Date,
  ): Promise<void> {
    if (!target.po) return;
    const status = resolveReceivedPoStatus(target.poLinesByItemId, lines);
    const sentAt = target.po.sentAt ?? receivedAt;
    await this.poRepository.saveStatus(target.po.id, status, sentAt);
  }

  private async rereadReceipt(id: string): Promise<IReceiptView> {
    const saved = await this.receiptRepository.findById(id);
    if (!saved) throw new Error(`Inserted receipt ${id} not found on re-read`);
    return saved;
  }

  private requestItemIds(lines: readonly ReceiptLineInput[]): string[] {
    return lines.flatMap((line) => (line.inventoryItemId !== null ? [line.inventoryItemId] : []));
  }
}
