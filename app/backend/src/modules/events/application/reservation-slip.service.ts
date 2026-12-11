import { Injectable, Logger } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import type { ReservationPaymentKind, ReservationPaymentView } from '@bar/contracts';
import { AuditLogService } from '../../../common/audit/audit-log.service.js';
import { DomainException } from '../../../common/domain-exception.js';
import { SlipVerifier, type SlipVerifyResult } from '../../payment/domain/ports/slip-verifier.port.js';
import { IReservationPaymentRepository } from '../domain/ports/reservation-payment.repository.port.js';
import type { IReservationPaymentRecord } from '../domain/reservations.types.js';
import { reservationNotFound, reservationNotOpen } from './reservation-errors.js';
import {
  invalidPaymentTransition,
  isPayableBooking,
  paymentNotFound,
  toReservationPaymentView,
} from './reservation-payment-fields.js';
import type {
  ISlipRejectEvidence,
  IVerifyReservationSlipCommand,
  VerifiedSlip,
} from './reservation-payment.types.js';
import { ReservationSlipCompleter } from './reservation-slip-completer.js';
import {
  AUDITED_SLIP_REJECTION_CODES,
  buildSlipRejectAuditFields,
  providerRejection,
} from './reservation-slip-errors.js';

/**
 * External slip verification for booking deposits and whole-bar fees (E⑥, BRIEF-105 P-3).
 * `verify()` is intentionally NOT `@Transactional()` so EasySlip runs outside any DB transaction (TX-4 / NEST-55)
 * and rejection audits commit in their own transaction after a rollback (TX-3).
 */
@Injectable()
export class ReservationSlipService {
  private readonly logger = new Logger(ReservationSlipService.name);

  public constructor(
    private readonly paymentRepository: IReservationPaymentRepository,
    private readonly slipVerifier: SlipVerifier,
    private readonly completer: ReservationSlipCompleter,
    private readonly auditLogService: AuditLogService,
  ) {}

  public async verify(command: IVerifyReservationSlipCommand): Promise<ReservationPaymentView> {
    const current = await this.loadPending(command.reservationId, command.kind);
    const verified = await this.verifyExternally(current, command);
    const saved = await this.completeOrAuditReject(command, current.id, verified);
    this.logger.log(`reservation_payment.paid id=${saved.id} kind=${saved.kind} via=slip_verify`);
    return toReservationPaymentView(saved);
  }

  private async loadPending(
    reservationId: string,
    kind: ReservationPaymentKind,
  ): Promise<IReservationPaymentRecord> {
    const row = await this.paymentRepository.findForPay(reservationId, kind);
    if (!row) throw reservationNotFound();
    if (!isPayableBooking(row.reservationStatus)) throw reservationNotOpen();
    if (!row.payment) throw paymentNotFound();
    if (row.payment.status !== 'pending') throw invalidPaymentTransition();
    return row.payment;
  }

  private async verifyExternally(
    current: IReservationPaymentRecord,
    command: IVerifyReservationSlipCommand,
  ): Promise<VerifiedSlip> {
    const result = await this.slipVerifier.verify(command.slip, { expectedAmount: current.amount });
    return await this.requireVerified(current.id, result);
  }

  private async requireVerified(paymentId: string, result: SlipVerifyResult): Promise<VerifiedSlip> {
    if (result.kind === 'verified') return result;
    const rejected = providerRejection(result);
    await this.recordRejection(paymentId, rejected.code, {});
    throw rejected;
  }

  private async completeOrAuditReject(
    command: IVerifyReservationSlipCommand,
    paymentId: string,
    verified: VerifiedSlip,
  ): Promise<IReservationPaymentRecord> {
    try {
      return await this.completer.complete(
        { reservationId: command.reservationId, kind: command.kind },
        verified,
      );
    } catch (error) {
      await this.auditIfRejected(paymentId, verified, error);
      throw error;
    }
  }

  private async auditIfRejected(paymentId: string, verified: VerifiedSlip, error: unknown): Promise<void> {
    if (!(error instanceof DomainException) || !AUDITED_SLIP_REJECTION_CODES.has(error.code)) return;
    await this.recordRejection(paymentId, error.code, {
      transRef: verified.transRef,
      amount: verified.amount,
    });
  }

  @Transactional()
  private async recordRejection(
    paymentId: string,
    reason: string,
    evidence: ISlipRejectEvidence,
  ): Promise<void> {
    await this.auditLogService.record({
      entity: 'reservation_payment',
      entityId: paymentId,
      action: 'REJECT',
      changedFields: buildSlipRejectAuditFields(reason, evidence),
    });
  }
}
