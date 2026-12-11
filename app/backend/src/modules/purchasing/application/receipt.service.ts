import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import type { CreateImageUploadUrl, CreateReceipt, ImageUploadUrl } from '@bar/contracts';
import { DomainException } from '../../../common/domain-exception.js';
import { StockAvailabilityService } from '../../inventory/application/stock-availability.service.js';
import type { StockChange } from '../../inventory/domain/stock-ledger.types.js';
import { IReceiptRepository } from '../domain/ports/receipt.repository.port.js';
import { ReceiptKeyTakenError } from '../domain/receipt.errors.js';
import type {
  IAttachedReceiptPhoto,
  ICreateReceiptCommand,
  IReceiptView,
  IReceiptWithPhotoUrl,
  IRecordReceiptResult,
} from '../domain/receipt.types.js';
import { ReceiptPhotoService } from './receipt-photo.service.js';
import { ReceiptRecorder } from './receipt-recorder.service.js';

/**
 * Orchestrates receipt creation outside any DB transaction (BRIEF-098 P-11, P-12, P-13, P-15).
 * S3 head/copy, presigned read URLs, cleanup, logging, and availability events all run outside the tx.
 */
@Injectable()
export class ReceiptService {
  private readonly logger = new Logger(ReceiptService.name);

  public constructor(
    private readonly receiptRepository: IReceiptRepository,
    private readonly photoService: ReceiptPhotoService,
    private readonly recorder: ReceiptRecorder,
    private readonly stockAvailability: StockAvailabilityService,
  ) {}

  public async createUploadUrl(input: CreateImageUploadUrl): Promise<ImageUploadUrl> {
    return await this.photoService.createUploadUrl(input);
  }

  public async create(command: ICreateReceiptCommand): Promise<IReceiptWithPhotoUrl> {
    const existing = await this.receiptRepository.findByClientKey(command.input.clientKey);
    return await this.replayOrCreate(command, existing);
  }

  private async replayOrCreate(
    command: ICreateReceiptCommand,
    existing: IReceiptView | null,
  ): Promise<IReceiptWithPhotoUrl> {
    if (existing) return await this.replayReceipt(existing, command.input);
    return await this.createNew(command);
  }

  private async createNew(command: ICreateReceiptCommand): Promise<IReceiptWithPhotoUrl> {
    const receiptId = randomUUID();
    const photo = await this.attachPhotoIfProvided(receiptId, command.input.photoKey);
    const outcome = await this.recordWithPhotoCleanup(receiptId, command, photo);
    if (outcome.replayed) return await this.signReplayed(outcome.receipt);
    return await this.finalizeCommitted(outcome, photo);
  }

  private async attachPhotoIfProvided(
    receiptId: string,
    photoKey: string | null,
  ): Promise<IAttachedReceiptPhoto | null> {
    if (photoKey === null) return null;
    return await this.photoService.attach(receiptId, photoKey);
  }

  private async recordWithPhotoCleanup(
    receiptId: string,
    command: ICreateReceiptCommand,
    photo: IAttachedReceiptPhoto | null,
  ): Promise<IRecordReceiptResult> {
    try {
      const outcome = await this.recorder.record({
        id: receiptId,
        input: command.input,
        actorId: command.actorId,
        photoKey: photo?.key ?? null,
      });
      if (outcome.replayed) await this.photoService.discard(photo);
      return outcome;
    } catch (error) {
      await this.photoService.discard(photo);
      if (error instanceof ReceiptKeyTakenError) {
        return await this.replayAfterKeyCollision(command.input);
      }
      throw error;
    }
  }

  // TX-3: after a 23505 rollback, re-read outside the aborted tx and replay (or 409 on mismatch).
  private async replayAfterKeyCollision(input: CreateReceipt): Promise<IRecordReceiptResult> {
    const existing = await this.receiptRepository.findByClientKey(input.clientKey);
    if (!existing) throw new ReceiptKeyTakenError(input.clientKey);
    this.assertReplayMatches(existing, input);
    return { receipt: existing, replayed: true, change: { crossings: [] } };
  }

  private async signReplayed(receipt: IReceiptView): Promise<IReceiptWithPhotoUrl> {
    const photoUrl = await this.photoService.signReadUrl(receipt.photoKey);
    return { receipt, photoUrl };
  }

  // P-11 steps 4 & 5: sign photoUrl, then release tmpKey → log receipt.saved → notifyStockChanged (swallowed on error).
  private async finalizeCommitted(
    outcome: IRecordReceiptResult,
    photo: IAttachedReceiptPhoto | null,
  ): Promise<IReceiptWithPhotoUrl> {
    const photoUrl = await this.photoService.signReadUrl(outcome.receipt.photoKey);
    await this.photoService.release(photo?.tmpKey);
    this.logSaved(outcome.receipt);
    await this.notifyStockSafely(outcome.receipt.id, outcome.change);
    return { receipt: outcome.receipt, photoUrl };
  }

  private async replayReceipt(existing: IReceiptView, input: CreateReceipt): Promise<IReceiptWithPhotoUrl> {
    this.assertReplayMatches(existing, input);
    return await this.signReplayed(existing);
  }

  private assertReplayMatches(existing: IReceiptView, input: CreateReceipt): void {
    const sameSource = existing.source === input.source;
    const sameTarget =
      input.source === 'po'
        ? (existing.po?.id ?? null) === input.poId
        : existing.supplierId === input.supplierId;
    if (!sameSource || !sameTarget) {
      throw new DomainException('IDEMPOTENCY_KEY_REUSED', 'รหัสคำขอนี้ใช้กับรายการอื่นแล้ว', 409);
    }
  }

  private logSaved(receipt: IReceiptView): void {
    const payload = {
      receiptId: receipt.id,
      source: receipt.source,
      lineCount: receipt.lines.length,
      total: receipt.total,
    };
    this.logger.log(`receipt.saved ${JSON.stringify(payload)}`);
  }

  private async notifyStockSafely(receiptId: string, change: StockChange): Promise<void> {
    try {
      await this.stockAvailability.notifyStockChanged(change);
    } catch {
      this.logger.warn(`receipt.notify_failed ${JSON.stringify({ receiptId })}`);
    }
  }
}
