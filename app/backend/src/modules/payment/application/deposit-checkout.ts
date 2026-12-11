import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { AuditLogService } from '../../../common/audit/audit-log.service.js';
import type { AuditFieldChange } from '../../../common/audit/audit-log.types.js';
import { Clock } from '../../../common/clock.js';
import { DomainException } from '../../../common/domain-exception.js';
import { fromSatang, toSatang } from '../../../common/money.js';
import { PaymentRepository } from '../domain/ports/payment.repository.port.js';
import { IVisitDeposit } from '../domain/ports/visit-deposit.port.js';
import type { IVisitDepositRecord, NewPayment, PaymentRecord } from '../domain/payment.types.js';
import type {
  IAppliedDeposit,
  IAttemptSlot,
  IDepositCheckoutInput,
  IHeldCheckoutInput,
  IPaymentPair,
  ReleaseReason,
} from './deposit-checkout.types.js';
import type { CreatePaymentInput } from './payment.types.js';

/**
 * Booking deposit at checkout (BRIEF-109 P-2, P-3; DR-039 step 4 as amended by DR-053). Runs inside the caller's
 * transaction. Lock order: visit → payment parts (part 2, then part 1) → reservation_payment → venue / used_slip.
 */
@Injectable()
export class DepositCheckout {
  private readonly logger = new Logger(DepositCheckout.name);

  public constructor(
    private readonly visitDeposit: IVisitDeposit,
    private readonly payments: PaymentRepository,
    private readonly auditLogService: AuditLogService,
    private readonly clock: Clock,
  ) {}

  /** The locked `paid` deposit to apply, or null for today's path. Only the locked row decides (P-2). */
  public async lockForCheckout(request: CreatePaymentInput): Promise<IVisitDepositRecord | null> {
    const rows = await this.visitDeposit.lockForVisit(request.visitId);
    const deposit = this.singleDeposit(rows);
    this.verifyShownDeposit(request, deposit);
    return this.usableDeposit(request, deposit);
  }

  public coversBill(input: IDepositCheckoutInput): boolean {
    return toSatang(input.deposit.amount) >= toSatang(input.snapshot.bill.remaining);
  }

  /** Part 2 of a held checkout: the rest of the bill after the deposit. */
  public restSlot(input: IDepositCheckoutInput): IAttemptSlot {
    const rest = toSatang(input.snapshot.bill.remaining) - toSatang(input.deposit.amount);
    return { attemptId: randomUUID(), partNo: 2, partCount: 2, amount: fromSatang(rest) };
  }

  /** Deposit ≥ bill: one completed part, the change in `payment_refund`, deposit applied. */
  public async payWhole(input: IDepositCheckoutInput): Promise<PaymentRecord[]> {
    const changeSatang = this.verifiedChange(input);
    const part = await this.payments.insert(this.wholePart(input), input.snapshot.uncoveredOrderIds);
    await this.insertChange(input, part.id, changeSatang);
    await this.applyDeposit(input.deposit, { paymentId: part.id, changeSatang });
    return [part];
  }

  /** Deposit < bill: part 1 held pending beside part 2; a rest paid at once completes both (DR-053 steps 1–2). */
  public async payHeld(input: IHeldCheckoutInput): Promise<PaymentRecord[]> {
    const held = await this.payments.insert(this.heldPart(input), input.snapshot.uncoveredOrderIds);
    const rest = await this.payments.insert(input.rest, input.snapshot.uncoveredOrderIds);
    if (rest.status !== 'completed') return [held, rest];
    return [await this.completeHeldPart(held, input.deposit), rest];
  }

  /** P-3 steps 1–2: unlocked read (part 1 refused), then the whole attempt locked, then its deposit row. */
  public async lockPair(paymentId: string): Promise<IPaymentPair> {
    const current = await this.payments.findById(paymentId);
    if (!current) throw new DomainException('NOT_FOUND', 'ไม่พบการชำระเงิน', 404);
    this.rejectHeldPart(current);
    const parts = await this.payments.lockAttemptParts(current.attemptId);
    return await this.toPair(parts, paymentId);
  }

  /** P-3 step 3: the rest completed → the held part completes and the deposit is applied. */
  public async completeHeld(pair: IPaymentPair): Promise<PaymentRecord | null> {
    if (!pair.held) return null;
    return await this.completeHeldPart(pair.held, this.requireDeposit(pair));
  }

  /** P-3 step 4: the rest cancelled or expired → the held part is cancelled with the same reason. */
  public async releaseHeld(pair: IPaymentPair, reason: ReleaseReason): Promise<PaymentRecord | null> {
    if (!pair.held) return null;
    this.requireHeldPending(pair.held);
    const released = await this.payments.save({ ...pair.held, status: 'cancelled', statusReason: reason });
    this.logger.log(`payment.deposit_released attemptId=${released.attemptId}`);
    return released;
  }

  /** DR-053 step 4: the held deposit part is never acted on directly. */
  public rejectHeldPart(record: PaymentRecord): void {
    if (record.reservationPaymentId === null) return;
    throw new DomainException('INVALID_STATE_TRANSITION', 'สถานะการชำระเงินไม่ถูกต้อง', 409);
  }

  private singleDeposit(rows: readonly IVisitDepositRecord[]): IVisitDepositRecord | null {
    if (rows.length > 1) throw new DomainException('CONFLICT', 'การเข้าใช้นี้มีมัดจำมากกว่าหนึ่งรายการ', 409);
    return rows[0] ?? null;
  }

  private verifyShownDeposit(request: CreatePaymentInput, deposit: IVisitDepositRecord | null): void {
    if (request.reservationPaymentId === undefined) return;
    if (deposit?.id === request.reservationPaymentId && deposit.status === 'paid') return;
    throw new DomainException('DEPOSIT_ALREADY_APPLIED', 'มัดจำนี้ถูกใช้ไปแล้ว — โหลดบิลใหม่', 409);
  }

  private usableDeposit(request: CreatePaymentInput, deposit: IVisitDepositRecord | null): IVisitDepositRecord | null {
    if (deposit?.status !== 'paid' || toSatang(deposit.amount) <= 0) return null;
    if (request.guestSessionId) {
      throw new DomainException('DEPOSIT_NEEDS_CASHIER', 'มีมัดจำ — เรียกพนักงานเพื่อชำระ', 409);
    }
    return deposit;
  }

  /** The change comes from the server; the cashier's figure only proves the screen was current (SEC-4). */
  private verifiedChange(input: IDepositCheckoutInput): number {
    const changeSatang = toSatang(input.deposit.amount) - toSatang(input.snapshot.bill.remaining);
    if (changeSatang === 0) return 0;
    const refund = input.request.refund;
    if (!refund) throw new DomainException('VALIDATION_ERROR', 'ระบุวิธีคืนเงินและหมายเหตุ', 400);
    if (toSatang(refund.amount) !== changeSatang) {
      throw new DomainException('BILL_CHANGED', 'ยอดเปลี่ยนแล้ว — โหลดบิลใหม่', 409);
    }
    return changeSatang;
  }

  private async insertChange(input: IDepositCheckoutInput, paymentId: string, changeSatang: number): Promise<void> {
    const refund = input.request.refund;
    if (!refund || changeSatang === 0) return;
    await this.payments.insertRefund({
      paymentId,
      amount: fromSatang(changeSatang),
      method: refund.method,
      note: refund.note,
    });
  }

  private wholePart(input: IDepositCheckoutInput): NewPayment {
    return {
      visitId: input.request.visitId,
      attemptId: randomUUID(),
      partNo: 1,
      partCount: 1,
      amount: input.snapshot.bill.remaining,
      method: input.deposit.method,
      status: 'completed',
      confirmedVia: input.deposit.confirmedVia,
      statusReason: null,
      statusNote: null,
      qrPayload: null,
      expiresAt: null,
      paidAt: this.clock.now(),
      guestSessionId: null,
      reservationPaymentId: input.deposit.id,
    };
  }

  private heldPart(input: IHeldCheckoutInput): NewPayment {
    return {
      visitId: input.request.visitId,
      attemptId: input.rest.attemptId,
      partNo: 1,
      partCount: 2,
      amount: input.deposit.amount,
      method: input.deposit.method,
      status: 'pending',
      confirmedVia: null,
      statusReason: null,
      statusNote: null,
      qrPayload: null,
      expiresAt: null,
      paidAt: null,
      guestSessionId: null,
      reservationPaymentId: input.deposit.id,
    };
  }

  private async completeHeldPart(held: PaymentRecord, deposit: IVisitDepositRecord): Promise<PaymentRecord> {
    this.requireHeldPending(held);
    if (deposit.status !== 'paid') {
      throw new DomainException('INVALID_STATE_TRANSITION', 'สถานะมัดจำไม่ถูกต้อง', 409);
    }
    const completed = await this.payments.save({
      ...held,
      status: 'completed',
      confirmedVia: deposit.confirmedVia,
      paidAt: this.clock.now(),
    });
    await this.applyDeposit(deposit, { paymentId: held.id, changeSatang: 0 });
    return completed;
  }

  private async applyDeposit(deposit: IVisitDepositRecord, applied: IAppliedDeposit): Promise<void> {
    await this.visitDeposit.markApplied(deposit.id);
    await this.auditLogService.record({
      entity: 'reservation_payment',
      entityId: deposit.id,
      action: 'UPDATE',
      changedFields: this.appliedFields(applied),
    });
    const refund = applied.changeSatang > 0 ? fromSatang(applied.changeSatang) : '0';
    this.logger.log(
      `payment.deposit_applied paymentId=${applied.paymentId} reservationPaymentId=${deposit.id} refund=${refund}`,
    );
  }

  private appliedFields(applied: IAppliedDeposit): Record<string, AuditFieldChange> {
    const fields: Record<string, AuditFieldChange> = {
      status: { from: 'paid', to: 'applied' },
      paymentId: { from: null, to: applied.paymentId },
    };
    if (applied.changeSatang > 0) fields.refundAmount = { from: null, to: fromSatang(applied.changeSatang) };
    return fields;
  }

  private async toPair(parts: readonly PaymentRecord[], paymentId: string): Promise<IPaymentPair> {
    const target = parts.find((part) => part.id === paymentId);
    if (!target) throw new DomainException('NOT_FOUND', 'ไม่พบการชำระเงิน', 404);
    this.rejectHeldPart(target);
    const held = parts.find((part) => part.reservationPaymentId !== null) ?? null;
    const deposit = held?.reservationPaymentId ? await this.visitDeposit.lockById(held.reservationPaymentId) : null;
    return { target, held, deposit };
  }

  /** The held part moves only together with the rest; any other state means the pair is already settled. */
  private requireHeldPending(held: PaymentRecord): void {
    if (held.status === 'pending') return;
    throw new DomainException('INVALID_STATE_TRANSITION', 'สถานะการชำระเงินไม่ถูกต้อง', 409);
  }

  private requireDeposit(pair: IPaymentPair): IVisitDepositRecord {
    if (pair.deposit) return pair.deposit;
    throw new DomainException('INVALID_STATE_TRANSITION', 'สถานะมัดจำไม่ถูกต้อง', 409);
  }
}
