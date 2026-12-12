import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Transactional } from '@nestjs-cls/transactional';
import type { Queue } from 'bullmq';
import {
  PAYMENT_STATUS_CHANGED,
  type Payment,
  type PaymentAttempt,
  type TodayPaymentsResponse,
} from '@bar/contracts';
import { AuditLogService } from '../../../common/audit/audit-log.service.js';
import type { AuditFieldChange } from '../../../common/audit/audit-log.types.js';
import { addDays, businessDate, businessDayStart } from '../../../common/business-date.js';
import { Clock } from '../../../common/clock.js';
import { DomainException } from '../../../common/domain-exception.js';
import { toSatang } from '../../../common/money.js';
import { PaymentConfigService } from '../../../providers/config/payment/config.service.js';
import { NotificationsService } from '../../notifications/notifications.service.js';
import { VenueSettingsService } from '../../venue/application/venue-settings.service.js';
import type { VenuePaymentAccount } from '../../venue/domain/venue.repository.js';
import { TableSeatService } from '../../venue/application/table-seat.service.js';
import { VisitService } from '../../venue/application/visit.service.js';
import { PaymentRepository } from '../domain/ports/payment.repository.port.js';
import { ISlipLedger } from '../domain/ports/slip-ledger.port.js';
import { SlipVerifier, type SlipVerifyResult } from '../domain/ports/slip-verifier.port.js';
import type { IVisitDepositRecord, NewPayment, PaymentRecord } from '../domain/payment.types.js';
import { BillService } from './bill.service.js';
import { DepositCheckout } from './deposit-checkout.js';
import type { IAttemptSlot } from './deposit-checkout.types.js';
import type {
  BillSnapshot,
  CreatePaymentInput,
  ISettledPayment,
  MarkPaidInput,
  PaymentExpiryJob,
  VerifySlipInput,
} from './payment.types.js';
import { PAYMENT_EXPIRY_QUEUE } from './payment.types.js';
import { draftPart, rejectMode } from './payment-draft.js';
import {
  completedRecord,
  rejectSlipMismatch,
  groupAttempts,
  providerRejection,
  statusChanged,
  summarizeTodayPayments,
  toAttempt,
  toPayment,
  verifiedRecord,
} from './present-payment.js';

const REJECTION_CODES = new Set([
  'SLIP_WRONG_RECEIVER',
  'SLIP_RECEIVER_UNCLEAR',
  'SLIP_AMOUNT_SHORT',
  'SLIP_ALREADY_USED',
]);

@Injectable()
export class PaymentService {
  private readonly logger = new Logger(PaymentService.name);

  public constructor(
    private readonly payments: PaymentRepository,
    private readonly clock: Clock,
    @InjectQueue(PAYMENT_EXPIRY_QUEUE) private readonly expiryQueue: Queue<PaymentExpiryJob>,
    private readonly visits: VisitService,
    private readonly bills: BillService,
    private readonly venues: VenueSettingsService,
    private readonly seats: TableSeatService,
    private readonly notifications: NotificationsService,
    private readonly ttl: PaymentConfigService,
    private readonly slips: SlipVerifier,
    private readonly audit: AuditLogService,
    private readonly slipLedger: ISlipLedger,
    private readonly depositCheckout: DepositCheckout,
  ) {}

  /** Every part of the attempt comes back; a booking deposit adds a part (BRIEF-109 P-2). */
  public async create(input: CreatePaymentInput): Promise<PaymentAttempt> {
    const parts = await this.insertAttempt(input);
    await this.afterCreate(parts);
    return toAttempt(parts);
  }

  public async getById(id: string): Promise<Payment> {
    const payment = await this.payments.findById(id);
    if (!payment) throw new DomainException('NOT_FOUND', 'ไม่พบการชำระเงิน', 404);
    return toPayment(payment);
  }

  public async attemptsFor(visitId: string): Promise<PaymentAttempt[]> {
    return groupAttempts(await this.payments.listByVisit(visitId));
  }

  public async getToday(now?: Date): Promise<TodayPaymentsResponse> {
    const target = now ?? this.clock.now();
    const rule = await this.venues.businessDayRule();
    const date = businessDate(target, rule.cutoff);
    const [from, to] = this.dayBounds(date, rule.cutoff);
    const records = await this.payments.findToday(from, to);
    return summarizeTodayPayments(date, records);
  }

  private dayBounds(date: string, cutoff: string): [Date, Date] {
    return [
      businessDayStart(date, cutoff),
      businessDayStart(addDays(date, 1), cutoff),
    ];
  }

  /** `staff_cancel` from the POS; the guest route passes `guest_cancel` so reports can tell them apart. */
  public async cancel(id: string, reason: 'staff_cancel' | 'guest_cancel' = 'staff_cancel'): Promise<Payment> {
    const settled = await this.cancelPending(id, reason);
    await this.removeExpiry(settled.payment.id);
    await this.emitSettled(settled);
    return settled.payment;
  }

  public async markPaid(input: MarkPaidInput): Promise<Payment> {
    const settled = await this.completePending(input);
    await this.removeExpiry(settled.payment.id);
    await this.emitSettled(settled);
    return settled.payment;
  }

  public async verifySlip(input: VerifySlipInput): Promise<Payment> {
    const current = await this.payments.findById(input.paymentId);
    if (!current) throw new DomainException('NOT_FOUND', 'ไม่พบการชำระเงิน', 404);
    if (current.method !== 'promptpay' || current.status !== 'pending') {
      throw new DomainException('INVALID_STATE_TRANSITION', 'สถานะการชำระเงินไม่ถูกต้อง', 409);
    }
    // P-3 step 1: a held deposit part is refused before EasySlip is called.
    this.depositCheckout.rejectHeldPart(current);
    const result = await this.slips.verify(input.slip, { expectedAmount: current.amount });
    if (result.kind !== 'verified') {
      const rejected = providerRejection(result);
      await this.recordRejection(current.id, rejected.code, {});
      throw rejected;
    }
    try {
      const settled = await this.completeFromSlip(current.id, result);
      await this.removeExpiry(settled.payment.id);
      await this.emitSettled(settled);
      return settled.payment;
    } catch (error) {
      if (!(error instanceof DomainException) || !REJECTION_CODES.has(error.code)) throw error;
      await this.recordRejection(current.id, error.code, { transRef: result.transRef, amount: result.amount });
      throw error;
    }
  }

  public async expire(paymentId: string): Promise<void> {
    const settled = await this.expirePending(paymentId);
    if (!settled) return;
    await this.emitSettled(settled);
  }

  @Transactional()
  private async insertAttempt(input: CreatePaymentInput): Promise<Payment[]> {
    await this.visits.lockLive(input.visitId);
    await this.rejectPending(input.visitId);
    const snapshot = await this.bills.forVisit(input.visitId);
    this.rejectEmpty(snapshot);
    const deposit = await this.depositCheckout.lockForCheckout(input);
    const saved = deposit
      ? await this.insertWithDeposit(input, snapshot, deposit)
      : [await this.insertPlain(input, snapshot)];
    return saved.map((record) => toPayment(record));
  }

  private async insertPlain(input: CreatePaymentInput, snapshot: BillSnapshot): Promise<PaymentRecord> {
    const account = await this.venues.lockedPaymentAccount();
    rejectMode(account, input.method);
    const slot = { attemptId: randomUUID(), partNo: 1, partCount: 1, amount: snapshot.bill.remaining };
    return await this.payments.insert(this.draft(input, slot, account), snapshot.uncoveredOrderIds);
  }

  /** Deposit ≥ bill: no QR, so no PromptPay / mode check (P-2). Deposit < bill: part 2 as a normal part. */
  private async insertWithDeposit(
    request: CreatePaymentInput,
    snapshot: BillSnapshot,
    deposit: IVisitDepositRecord,
  ): Promise<PaymentRecord[]> {
    const input = { request, snapshot, deposit };
    if (this.depositCheckout.coversBill(input)) return await this.depositCheckout.payWhole(input);
    const account = await this.venues.lockedPaymentAccount();
    rejectMode(account, request.method);
    const rest = this.draft(request, this.depositCheckout.restSlot(input), account);
    return await this.depositCheckout.payHeld({ ...input, rest });
  }

  @Transactional()
  private async cancelPending(id: string, reason: 'staff_cancel' | 'guest_cancel'): Promise<ISettledPayment> {
    const pair = await this.depositCheckout.lockPair(id);
    const locked = this.requirePending(pair.target);
    locked.status = 'cancelled';
    locked.statusReason = reason;
    const saved = await this.payments.save(locked);
    return this.settled(saved, await this.depositCheckout.releaseHeld(pair, reason));
  }

  @Transactional()
  private async completePending(input: MarkPaidInput): Promise<ISettledPayment> {
    const pair = await this.depositCheckout.lockPair(input.paymentId);
    const locked = this.requirePending(pair.target);
    const saved = await this.payments.save(completedRecord(locked, input, this.clock.now()));
    return this.settled(saved, await this.depositCheckout.completeHeld(pair));
  }

  @Transactional()
  private async completeFromSlip(
    paymentId: string,
    result: Extract<SlipVerifyResult, { kind: 'verified' }>,
  ): Promise<ISettledPayment> {
    const pair = await this.depositCheckout.lockPair(paymentId);
    const locked = this.requirePending(pair.target);
    rejectSlipMismatch(locked, result);
    // DR-041 + P-3 lock order: attempt parts → deposit row (lockPair) → used_slip → saves; a spent slip aborts.
    await this.slipLedger.spend({ transRef: result.transRef, ownerType: 'payment', ownerId: locked.id });
    const saved = await this.payments.save(verifiedRecord(locked, result, this.clock.now()));
    return this.settled(saved, await this.depositCheckout.completeHeld(pair));
  }

  @Transactional()
  private async recordRejection(
    paymentId: string,
    reason: string,
    evidence: { transRef?: string; amount?: string },
  ): Promise<void> {
    const changedFields: Record<string, AuditFieldChange> = {
      reason: { from: null, to: reason },
    };
    if (evidence.transRef) changedFields.transRef = { from: null, to: evidence.transRef };
    if (evidence.amount) changedFields.amount = { from: null, to: evidence.amount };
    await this.audit.record({
      entity: 'payment',
      entityId: paymentId,
      action: 'REJECT',
      changedFields,
    });
  }

  /** Only the QR part has an expiry job; a held deposit part never expires on its own. */
  @Transactional()
  private async expirePending(paymentId: string): Promise<ISettledPayment | null> {
    const current = await this.payments.findById(paymentId);
    if (!current || current.reservationPaymentId !== null) return null;
    const pair = await this.depositCheckout.lockPair(paymentId);
    const locked = pair.target;
    if (locked.status !== 'pending' || !this.isDue(locked)) return null;
    locked.status = 'cancelled';
    locked.statusReason = 'expired';
    const saved = await this.payments.save(locked);
    return this.settled(saved, await this.depositCheckout.releaseHeld(pair, 'expired'));
  }

  private requirePending(locked: PaymentRecord): PaymentRecord {
    if (locked.status === 'pending') return locked;
    throw new DomainException('INVALID_STATE_TRANSITION', 'สถานะการชำระเงินไม่ถูกต้อง', 409);
  }

  private settled(payment: PaymentRecord, held: PaymentRecord | null): ISettledPayment {
    return { payment: toPayment(payment), held: held ? toPayment(held) : null };
  }

  /** `details` is the whole pending attempt — both parts when a deposit is held (P-2). */
  private async rejectPending(visitId: string): Promise<void> {
    const pending = await this.payments.findPendingByVisit(visitId);
    if (!pending) return;
    const parts = await this.payments.listAttempt(pending.attemptId);
    throw new DomainException('PAYMENT_IN_FLIGHT', 'มีการชำระเงินที่ยังไม่จบ', 409, {
      details: toAttempt(parts.map((part) => toPayment(part))),
    });
  }

  private rejectEmpty(snapshot: BillSnapshot): void {
    if (toSatang(snapshot.bill.remaining) > 0) return;
    throw new DomainException('NOTHING_TO_PAY', 'ไม่มียอดที่ต้องชำระ', 409);
  }

  private draft(input: CreatePaymentInput, slot: IAttemptSlot, account: VenuePaymentAccount): NewPayment {
    return draftPart(input, slot, { now: this.clock.now(), ttlSeconds: this.ttl.qrTtlSeconds, account });
  }

  private isDue(payment: PaymentRecord): boolean {
    if (!payment.expiresAt) return false;
    return this.clock.now().getTime() >= payment.expiresAt.getTime();
  }

  private async scheduleExpiry(payment: Payment): Promise<void> {
    if (payment.status !== 'pending' || !payment.expiresAt) return;
    const delay = Math.max(new Date(payment.expiresAt).getTime() - this.clock.now().getTime(), 0);
    try {
      await this.expiryQueue.add('expire', { paymentId: payment.id }, { jobId: payment.id, delay });
    } catch {
      this.logger.error(`expiry enqueue failed ${payment.id}`);
    }
  }

  private async removeExpiry(paymentId: string): Promise<void> {
    try {
      const job = await this.expiryQueue.getJob(paymentId);
      await job?.remove();
    } catch {
      this.logger.error(`expiry remove failed ${paymentId}`);
    }
  }

  private async afterCreate(parts: readonly Payment[]): Promise<void> {
    for (const part of parts) await this.scheduleExpiry(part);
    for (const part of parts) await this.emitChanged(part);
  }

  private async emitSettled(settled: ISettledPayment): Promise<void> {
    await this.emitChanged(settled.payment);
    if (settled.held) await this.emitChanged(settled.held);
  }

  /** Staff event, the phones' `tab.changed` ping, and the "แจ้งโอนแล้ว" bell clears once the payment leaves pending. */
  private async emitChanged(payment: Payment): Promise<void> {
    this.notifications.emitToStaff(PAYMENT_STATUS_CHANGED, statusChanged(payment));
    this.notifications.emitTabChanged(payment.visitId);
    if (payment.status === 'pending') return;
    try {
      await this.seats.clearTransferCall(payment.visitId);
    } catch {
      this.logger.error(`transfer bell clear failed ${payment.id}`);
    }
  }

  /** Raw rows for the guest routes, which build their own slim view. */
  public findRecord(id: string): Promise<PaymentRecord | null> {
    return this.payments.findById(id);
  }

  public findPendingRecord(visitId: string): Promise<PaymentRecord | null> {
    return this.payments.findPendingByVisit(visitId);
  }
}
