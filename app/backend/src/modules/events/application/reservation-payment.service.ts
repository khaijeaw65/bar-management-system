import { Injectable, Logger } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import type {
  ReservationPaymentKind,
  ReservationPaymentQr,
  ReservationPaymentView,
} from '@bar/contracts';
import { AuditLogService } from '../../../common/audit/audit-log.service.js';
import type { AuditFieldChange } from '../../../common/audit/audit-log.types.js';
import { Clock } from '../../../common/clock.js';
import { IPromptPayQr } from '../domain/ports/promptpay-qr.port.js';
import { IReservationPaymentRepository } from '../domain/ports/reservation-payment.repository.port.js';
import { IReservationRepository } from '../domain/ports/reservation.repository.port.js';
import type { ILockedReservation, IReservationPaymentRecord } from '../domain/reservations.types.js';
import { reservationNotFound, reservationNotOpen } from './reservation-errors.js';
import {
  buildForfeitAuditFields,
  buildRecordAuditFields,
  buildRefundAuditFields,
  invalidPaymentTransition,
  isPayableBooking,
  paymentNotFound,
  toReservationPaymentView,
} from './reservation-payment-fields.js';
import type {
  IForfeitReservationPaymentCommand,
  IRecordReservationPaymentCommand,
  IRefundReservationPaymentCommand,
  IReservationPaymentTarget,
} from './reservation-payment.types.js';

/**
 * QR, hand record, refund and forfeit for booking deposits and whole-bar fees (E⑥, BRIEF-105 P-2, P-4, P-5).
 * Lock order on every write: reservation row → reservation_payment row → (venue FOR SHARE on QR) (TX-2).
 */
@Injectable()
export class ReservationPaymentService {
  private readonly logger = new Logger(ReservationPaymentService.name);

  public constructor(
    private readonly reservationRepository: IReservationRepository,
    private readonly paymentRepository: IReservationPaymentRepository,
    private readonly promptPayQr: IPromptPayQr,
    private readonly auditLogService: AuditLogService,
    private readonly clock: Clock,
  ) {}

  @Transactional()
  public async qr(target: IReservationPaymentTarget): Promise<ReservationPaymentQr> {
    const payment = await this.lockPendingForPay(target.reservationId, target.kind);
    const payload = await this.promptPayQr.payloadFor(payment.amount);
    await this.persistQrIfChanged(payment, payload);
    return { qrPayload: payload, amount: payment.amount, kind: payment.kind };
  }

  public async record(command: IRecordReservationPaymentCommand): Promise<ReservationPaymentView> {
    const saved = await this.recordInTransaction(command);
    this.logger.log(`reservation_payment.paid id=${saved.id} kind=${saved.kind} via=${saved.confirmedVia}`);
    return toReservationPaymentView(saved);
  }

  public async refund(command: IRefundReservationPaymentCommand): Promise<ReservationPaymentView> {
    const saved = await this.refundInTransaction(command);
    this.logger.log(`reservation_payment.refunded id=${saved.id} kind=${saved.kind}`);
    return toReservationPaymentView(saved);
  }

  public async forfeit(command: IForfeitReservationPaymentCommand): Promise<ReservationPaymentView> {
    const saved = await this.forfeitInTransaction(command);
    this.logger.log(`reservation_payment.forfeited id=${saved.id} kind=${saved.kind}`);
    return toReservationPaymentView(saved);
  }

  @Transactional()
  private async recordInTransaction(command: IRecordReservationPaymentCommand): Promise<IReservationPaymentRecord> {
    const payment = await this.lockPendingForPay(command.reservationId, command.kind);
    const previousMethod = payment.method;
    const saved = await this.saveRecordedPayment(payment, command);
    await this.writeAudit(saved.id, buildRecordAuditFields(previousMethod, saved.method, command.note));
    return saved;
  }

  @Transactional()
  private async refundInTransaction(command: IRefundReservationPaymentCommand): Promise<IReservationPaymentRecord> {
    const payment = await this.lockPaidForResolve(command.reservationId, command.kind);
    const saved = await this.saveResolvedPayment(payment, 'refunded', command);
    await this.writeAudit(saved.id, buildRefundAuditFields(command.method, command.note));
    return saved;
  }

  @Transactional()
  private async forfeitInTransaction(command: IForfeitReservationPaymentCommand): Promise<IReservationPaymentRecord> {
    const payment = await this.lockPaidForResolve(command.reservationId, command.kind);
    const saved = await this.saveResolvedPayment(payment, 'forfeited', command);
    await this.writeAudit(saved.id, buildForfeitAuditFields(command.note));
    return saved;
  }

  private async lockPendingForPay(
    reservationId: string,
    kind: ReservationPaymentKind,
  ): Promise<IReservationPaymentRecord> {
    const reservation = await this.lockReservation(reservationId);
    if (!isPayableBooking(reservation.status)) throw reservationNotOpen();
    const payment = await this.lockPayment(reservationId, kind);
    if (payment.status !== 'pending') throw invalidPaymentTransition();
    return payment;
  }

  private async lockPaidForResolve(
    reservationId: string,
    kind: ReservationPaymentKind,
  ): Promise<IReservationPaymentRecord> {
    const reservation = await this.lockReservation(reservationId);
    if (reservation.status !== 'cancelled') throw reservationNotOpen();
    const payment = await this.lockPayment(reservationId, kind);
    if (payment.status !== 'paid') throw invalidPaymentTransition();
    return payment;
  }

  private async lockReservation(reservationId: string): Promise<ILockedReservation> {
    const reservation = await this.reservationRepository.lockById(reservationId);
    if (!reservation) throw reservationNotFound();
    return reservation;
  }

  private async lockPayment(
    reservationId: string,
    kind: ReservationPaymentKind,
  ): Promise<IReservationPaymentRecord> {
    const payment = await this.paymentRepository.lockByReservationKind(reservationId, kind);
    if (!payment) throw paymentNotFound();
    return payment;
  }

  private async persistQrIfChanged(payment: IReservationPaymentRecord, payload: string): Promise<void> {
    if (payment.qrPayload === payload) return;
    await this.paymentRepository.save({
      id: payment.id,
      reservationId: payment.reservationId,
      kind: payment.kind,
      amount: payment.amount,
      method: payment.method,
      status: payment.status,
      qrPayload: payload,
      slipTransRef: payment.slipTransRef,
      confirmedVia: payment.confirmedVia,
      paidAt: payment.paidAt,
      resolvedBy: payment.resolvedBy,
      resolvedNote: payment.resolvedNote,
    });
  }

  private async saveRecordedPayment(
    payment: IReservationPaymentRecord,
    command: IRecordReservationPaymentCommand,
  ): Promise<IReservationPaymentRecord> {
    return await this.paymentRepository.save({
      id: payment.id,
      reservationId: payment.reservationId,
      kind: payment.kind,
      amount: payment.amount,
      method: command.method,
      status: 'paid',
      qrPayload: payment.qrPayload,
      slipTransRef: null,
      confirmedVia: command.method === 'cash' ? 'cash' : 'manual',
      paidAt: this.clock.now(),
      resolvedBy: payment.resolvedBy,
      resolvedNote: payment.resolvedNote,
    });
  }

  private async saveResolvedPayment(
    payment: IReservationPaymentRecord,
    status: 'refunded' | 'forfeited',
    command: IRefundReservationPaymentCommand | IForfeitReservationPaymentCommand,
  ): Promise<IReservationPaymentRecord> {
    // P-5: `method` stays as how the money came in; refund method lives in audit_log only.
    return await this.paymentRepository.save({
      id: payment.id,
      reservationId: payment.reservationId,
      kind: payment.kind,
      amount: payment.amount,
      method: payment.method,
      status,
      qrPayload: payment.qrPayload,
      slipTransRef: payment.slipTransRef,
      confirmedVia: payment.confirmedVia,
      paidAt: payment.paidAt,
      resolvedBy: command.staffId,
      resolvedNote: command.note,
    });
  }

  private async writeAudit(paymentId: string, changedFields: Record<string, AuditFieldChange>): Promise<void> {
    await this.auditLogService.record({
      entity: 'reservation_payment',
      entityId: paymentId,
      action: 'UPDATE',
      changedFields,
    });
  }
}
