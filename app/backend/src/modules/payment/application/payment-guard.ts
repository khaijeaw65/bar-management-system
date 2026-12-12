import { Injectable } from '@nestjs/common';
import { DomainException } from '../../../common/domain-exception.js';
import { PaymentRepository } from '../domain/ports/payment.repository.port.js';
import { toAttempt, toPayment } from './present-payment.js';

@Injectable()
export class PaymentGuard {
  public constructor(
    private readonly payments: PaymentRepository,
  ) {}

  public async assertNoPaymentInFlight(visitId: string): Promise<void> {
    const pending = await this.payments.findPendingByVisit(visitId);
    if (!pending) return;
    // The whole attempt: a held deposit part rides beside the QR part (BRIEF-109 P-2).
    const parts = await this.payments.listAttempt(pending.attemptId);
    throw new DomainException('PAYMENT_IN_FLIGHT', 'มีการชำระเงินที่ยังไม่จบ', 409, {
      details: toAttempt(parts.map((part) => toPayment(part))),
    });
  }

  public async assertNoPaymentInFlightForVenue(): Promise<void> {
    if (!(await this.payments.hasPending())) return;
    throw new DomainException('PAYMENT_IN_FLIGHT', 'มีการชำระเงินที่ยังไม่จบ', 409);
  }
}
