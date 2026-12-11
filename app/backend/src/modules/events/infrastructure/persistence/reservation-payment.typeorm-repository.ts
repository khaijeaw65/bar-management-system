import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import type { INewReservationPayment } from '../../domain/reservations.types.js';
import { IReservationPaymentRepository } from '../../domain/ports/reservation-payment.repository.port.js';
import { ReservationPaymentEntity } from './reservation-payment.entity.js';

@Injectable()
export class ReservationPaymentTypeormRepository implements IReservationPaymentRepository {
  public constructor(private readonly txHost: TransactionHost<TransactionalAdapterTypeOrm>) {}

  public async insertPending(payment: INewReservationPayment): Promise<void> {
    const repository = this.txHost.tx.getRepository(ReservationPaymentEntity);
    const row = repository.create({
      reservationId: payment.reservationId,
      kind: payment.kind,
      amount: payment.amount,
      method: 'promptpay',
      status: 'pending',
    });
    await repository.save(row);
  }
}
