import { Injectable } from '@nestjs/common';
import type { IPaidPaymentRecord } from '../domain/payment.types.js';
import { PaymentRepository } from '../domain/ports/payment.repository.port.js';

/** The shift module's only read of `payment` (design *Rules*): paid inside a window, any status. */
@Injectable()
export class PaymentWindowQuery {
  public constructor(private readonly paymentRepository: PaymentRepository) {}

  public async paidBetween(from: Date, toExclusive: Date): Promise<IPaidPaymentRecord[]> {
    return await this.paymentRepository.findPaidBetween(from, toExclusive);
  }
}
