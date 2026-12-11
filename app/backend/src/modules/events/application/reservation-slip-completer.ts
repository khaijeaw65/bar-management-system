import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import { AuditLogService } from '../../../common/audit/audit-log.service.js';
import { Clock } from '../../../common/clock.js';
import { toSatang } from '../../../common/money.js';
import { ISlipLedger } from '../../payment/domain/ports/slip-ledger.port.js';
import { IReservationPaymentRepository } from '../domain/ports/reservation-payment.repository.port.js';
import { IReservationRepository } from '../domain/ports/reservation.repository.port.js';
import type { IReservationPaymentRecord } from '../domain/reservations.types.js';
import { reservationNotFound, reservationNotOpen } from './reservation-errors.js';
import {
  invalidPaymentTransition,
  isPayableBooking,
  paymentNotFound,
} from './reservation-payment-fields.js';
import type { IReservationPaymentTarget, VerifiedSlip } from './reservation-payment.types.js';
import {
  amountShort,
  buildSlipPaidAuditFields,
  receiverUnclear,
  wrongReceiver,
} from './reservation-slip-errors.js';

/**
 * In-transaction completion half of reservation slip verification (BRIEF-105 P-3, split for NEST-71 ≤ 5 injections).
 * Lock order: reservation row → reservation_payment row → used_slip (TX-2).
 */
@Injectable()
export class ReservationSlipCompleter {
  public constructor(
    private readonly reservationRepository: IReservationRepository,
    private readonly paymentRepository: IReservationPaymentRepository,
    private readonly slipLedger: ISlipLedger,
    private readonly auditLogService: AuditLogService,
    private readonly clock: Clock,
  ) {}

  @Transactional()
  public async complete(
    target: IReservationPaymentTarget,
    result: VerifiedSlip,
  ): Promise<IReservationPaymentRecord> {
    const payment = await this.lockPendingPayment(target);
    this.verifySlipMatches(payment, result);
    await this.spendSlip(payment.id, result.transRef);
    const saved = await this.savePaidPayment(payment, result);
    await this.writePaidAudit(saved.id, result);
    return saved;
  }

  // DR-041 lock order: reservation → reservation_payment → used_slip; a spent slip aborts this transaction.
  private async spendSlip(paymentId: string, transRef: string): Promise<void> {
    await this.slipLedger.spend({
      transRef,
      ownerType: 'reservation_payment',
      ownerId: paymentId,
    });
  }

  private async lockPendingPayment(target: IReservationPaymentTarget): Promise<IReservationPaymentRecord> {
    const reservation = await this.reservationRepository.lockById(target.reservationId);
    if (!reservation) throw reservationNotFound();
    if (!isPayableBooking(reservation.status)) throw reservationNotOpen();
    const payment = await this.paymentRepository.lockByReservationKind(target.reservationId, target.kind);
    if (!payment) throw paymentNotFound();
    if (payment.status !== 'pending') throw invalidPaymentTransition();
    return payment;
  }

  private verifySlipMatches(payment: IReservationPaymentRecord, result: VerifiedSlip): void {
    if (result.receiverMatch === 'not_matched') throw wrongReceiver();
    if (result.receiverMatch === 'unknown') throw receiverUnclear();
    if (toSatang(result.amount) < toSatang(payment.amount)) throw amountShort();
  }

  private async savePaidPayment(
    payment: IReservationPaymentRecord,
    result: VerifiedSlip,
  ): Promise<IReservationPaymentRecord> {
    return await this.paymentRepository.save({
      id: payment.id,
      reservationId: payment.reservationId,
      kind: payment.kind,
      amount: payment.amount,
      method: 'promptpay',
      status: 'paid',
      qrPayload: payment.qrPayload,
      slipTransRef: result.transRef,
      confirmedVia: 'slip_verify',
      paidAt: this.clock.now(),
      resolvedBy: payment.resolvedBy,
      resolvedNote: payment.resolvedNote,
    });
  }

  private async writePaidAudit(paymentId: string, result: VerifiedSlip): Promise<void> {
    await this.auditLogService.record({
      entity: 'reservation_payment',
      entityId: paymentId,
      action: 'UPDATE',
      changedFields: buildSlipPaidAuditFields(result.transRef, result.amount),
    });
  }
}
