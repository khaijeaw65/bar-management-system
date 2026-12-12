import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import type { ReservationPaymentKind } from '@bar/contracts';
import type { Repository } from 'typeorm';
import type {
  INewReservationPayment,
  IReservationPaymentForPay,
  IReservationPaymentRecord,
} from '../../domain/reservations.types.js';
import { IReservationPaymentRepository } from '../../domain/ports/reservation-payment.repository.port.js';
import { ReservationPaymentEntity } from './reservation-payment.entity.js';
import {
  fromReservationPaymentEntity,
  toReservationPaymentForPay,
  toReservationPaymentRecord,
} from './reservation.rows.js';
import { FIND_PAYMENT_FOR_PAY, LOCK_RESERVATION_PAYMENT } from './reservation.sql.js';

@Injectable()
export class ReservationPaymentTypeormRepository implements IReservationPaymentRepository {
  public constructor(private readonly txHost: TransactionHost<TransactionalAdapterTypeOrm>) {}

  public async insertPending(payment: INewReservationPayment): Promise<void> {
    const repository = this.payments();
    const row = repository.create({
      reservationId: payment.reservationId,
      kind: payment.kind,
      amount: payment.amount,
      method: 'promptpay',
      status: 'pending',
    });
    await repository.save(row);
  }

  public async findForPay(
    reservationId: string,
    kind: ReservationPaymentKind,
  ): Promise<IReservationPaymentForPay | null> {
    const rows: Array<Record<string, unknown>> = await this.txHost.tx.query(FIND_PAYMENT_FOR_PAY, [
      reservationId,
      kind,
    ]);
    return rows[0] ? toReservationPaymentForPay(rows[0]) : null;
  }

  public async lockByReservationKind(
    reservationId: string,
    kind: ReservationPaymentKind,
  ): Promise<IReservationPaymentRecord | null> {
    const rows: Array<Record<string, unknown>> = await this.txHost.tx.query(LOCK_RESERVATION_PAYMENT, [
      reservationId,
      kind,
    ]);
    return rows[0] ? toReservationPaymentRecord(rows[0]) : null;
  }

  public async save(record: IReservationPaymentRecord): Promise<IReservationPaymentRecord> {
    const repository = this.payments();
    const entity = await repository.findOneOrFail({ where: { id: record.id } });
    entity.method = record.method;
    entity.status = record.status;
    entity.qrPayload = record.qrPayload;
    entity.slipTransRef = record.slipTransRef;
    entity.confirmedVia = record.confirmedVia;
    entity.paidAt = record.paidAt;
    entity.resolvedBy = record.resolvedBy;
    entity.resolvedNote = record.resolvedNote;
    const saved = await repository.save(entity);
    return fromReservationPaymentEntity(saved);
  }

  private payments(): Repository<ReservationPaymentEntity> {
    return this.txHost.tx.getRepository(ReservationPaymentEntity);
  }
}
