import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import { ClsService } from 'nestjs-cls';
import { QueryFailedError, type EntityManager } from 'typeorm';
import type {
  PaymentConfirmedVia,
  PaymentMethod,
  PaymentStatus,
  PaymentStatusReason,
} from '@bar/contracts';
import { DomainException } from '../../../../common/domain-exception.js';
import { money } from '../../../../common/money.js';
import {
  readDate,
  readOptionalDate,
  readOptionalText,
  readText,
} from '../../../../common/persistence/row-values.js';
import type { PaymentRepository } from '../../domain/ports/payment.repository.port.js';
import type {
  INewPaymentRefund,
  IPaidPaymentRecord,
  NewPayment,
  PaymentRecord,
  TodayPaymentRecord,
} from '../../domain/payment.types.js';
import { PaymentOrderLink } from './payment-order.entity.js';
import { Payment } from './payment.entity.js';

// Part 2 first, then part 1 — every paired path takes this one statement, so two paths never cross (P-3).
const LOCK_ATTEMPT = `SELECT id FROM payment WHERE attempt_id = $1 ORDER BY part_no DESC FOR UPDATE`;
// payment_refund is append-only: no updated_* columns, created_by from the request's CLS user.
const INSERT_REFUND = `
  INSERT INTO payment_refund (payment_id, amount, method, note, created_by)
  VALUES ($1, $2, $3, $4, $5)
`;
const COVERED_ORDERS = `
  SELECT po.order_id
  FROM payment_order po
  JOIN payment p ON p.id = po.payment_id
  WHERE p.visit_id = $1 AND p.status = 'completed'
`;
const PENDING_VISITS = `
  SELECT DISTINCT visit_id
  FROM payment
  WHERE status = 'pending' AND visit_id = ANY($1::uuid[])
`;
const TODAY_PAYMENTS = `
  SELECT
    p.id,
    p.visit_id,
    COALESCE(ts.label, '') AS seat_label,
    p.part_no,
    p.part_count,
    p.amount,
    p.method,
    p.status,
    p.confirmed_via,
    p.slip_trans_ref,
    p.status_reason,
    p.paid_at,
    p.created_at
  FROM payment p
  JOIN visit v ON v.id = p.visit_id
  LEFT JOIN table_seat ts ON ts.id = v.table_seat_id
  WHERE p.created_at >= $1 AND p.created_at < $2
  ORDER BY p.created_at DESC, p.part_no DESC
`;
// Shift windows (BRIEF-117 P-4): by paid_at, any status — the shift module applies its own status rule.
const PAID_BETWEEN = `
  SELECT
    p.id,
    COALESCE(ts.label, '') AS seat_label,
    p.amount,
    p.method,
    p.status,
    p.confirmed_via,
    p.status_reason,
    p.status_note,
    p.paid_at,
    su.display_name AS confirmed_by_name
  FROM payment p
  JOIN visit v ON v.id = p.visit_id
  LEFT JOIN table_seat ts ON ts.id = v.table_seat_id
  LEFT JOIN staff_user su ON su.id = p.updated_by
  WHERE p.paid_at >= $1 AND p.paid_at < $2
  ORDER BY p.paid_at ASC, p.id ASC
`;

@Injectable()
export class PaymentTypeormRepository implements PaymentRepository {
  public constructor(
    private readonly txHost: TransactionHost<TransactionalAdapterTypeOrm>,
    private readonly cls: ClsService,
  ) {}

  public async insert(payment: NewPayment, orderIds: readonly string[]): Promise<PaymentRecord> {
    const saved = await this.payments.save(this.payments.create(payment));
    for (const orderId of orderIds) await this.link(saved.id, orderId);
    return this.toRecord(saved);
  }

  public async lockAttemptParts(attemptId: string): Promise<PaymentRecord[]> {
    await this.manager.query(LOCK_ATTEMPT, [attemptId]);
    return this.listAttempt(attemptId);
  }

  public async listAttempt(attemptId: string): Promise<PaymentRecord[]> {
    const rows = await this.payments.find({ where: { attemptId }, order: { partNo: 'ASC' } });
    return rows.map((row) => this.toRecord(row));
  }

  public async insertRefund(refund: INewPaymentRefund): Promise<void> {
    await this.manager.query(INSERT_REFUND, [
      refund.paymentId,
      refund.amount,
      refund.method,
      refund.note,
      this.staffId(),
    ]);
  }

  public async save(payment: PaymentRecord): Promise<PaymentRecord> {
    const entity = await this.payments.findOneBy({ id: payment.id });
    if (!entity) throw new Error('payment row missing');
    this.apply(entity, payment);
    try {
      return this.toRecord(await this.payments.save(entity));
    } catch (error) {
      if (this.reusedSlip(error)) throw new DomainException('SLIP_ALREADY_USED', 'สลิปนี้ใช้แล้ว', 409);
      throw error;
    }
  }

  public async findById(id: string): Promise<PaymentRecord | null> {
    const entity = await this.payments.findOneBy({ id });
    return entity ? this.toRecord(entity) : null;
  }

  public async findPendingByVisit(visitId: string): Promise<PaymentRecord | null> {
    // A held deposit part is pending beside the rest (DR-053): the guest view and guards want the rest.
    const entity = await this.payments.findOne({
      where: { visitId, status: 'pending' },
      order: { reservationPaymentId: { direction: 'ASC', nulls: 'FIRST' }, partNo: 'DESC' },
    });
    return entity ? this.toRecord(entity) : null;
  }

  public async hasPending(): Promise<boolean> {
    const count = await this.payments.count({ where: { status: 'pending' } });
    return count > 0;
  }

  public async listByVisit(visitId: string): Promise<PaymentRecord[]> {
    const rows = await this.payments.find({ where: { visitId }, order: { createdAt: 'ASC', partNo: 'ASC' } });
    return rows.map((row) => this.toRecord(row));
  }

  public async coveredOrderIds(visitId: string): Promise<string[]> {
    const rows: unknown = await this.manager.query(COVERED_ORDERS, [visitId]);
    return this.ids(rows, 'order_id');
  }

  public async pendingVisitIds(visitIds: readonly string[]): Promise<string[]> {
    if (visitIds.length === 0) return [];
    const rows: unknown = await this.manager.query(PENDING_VISITS, [visitIds]);
    return this.ids(rows, 'visit_id');
  }

  public async findToday(from: Date, to: Date): Promise<TodayPaymentRecord[]> {
    const rows: unknown = await this.manager.query(TODAY_PAYMENTS, [from, to]);
    if (!Array.isArray(rows)) return [];
    return rows.map((row) => this.toTodayRecord(row as Record<string, unknown>));
  }

  public async findPaidBetween(from: Date, toExclusive: Date): Promise<IPaidPaymentRecord[]> {
    const rows: unknown = await this.manager.query(PAID_BETWEEN, [from, toExclusive]);
    // A non-array result is a driver fault, never "no payments" (CORE-02): the shift close would freeze 0.00.
    if (!Array.isArray(rows)) throw new Error('payment window query did not return rows');
    return rows.map((row) => this.toPaidRecord(row as Record<string, unknown>));
  }

  private async link(paymentId: string, orderId: string): Promise<void> {
    const links = this.manager.getRepository(PaymentOrderLink);
    await links.save(links.create({ paymentId, orderId }));
  }

  private apply(entity: Payment, payment: PaymentRecord): void {
    entity.status = payment.status;
    entity.confirmedVia = payment.confirmedVia;
    entity.statusReason = payment.statusReason;
    entity.statusNote = payment.statusNote;
    entity.paidAt = payment.paidAt;
    entity.slipTransRef = payment.slipTransRef;
    entity.slipAmount = payment.slipAmount;
  }

  private toRecord(entity: Payment): PaymentRecord {
    return {
      id: entity.id,
      attemptId: entity.attemptId,
      visitId: entity.visitId,
      partNo: Number(entity.partNo),
      partCount: Number(entity.partCount),
      amount: entity.amount,
      method: entity.method,
      status: entity.status,
      confirmedVia: entity.confirmedVia,
      slipTransRef: entity.slipTransRef,
      slipAmount: entity.slipAmount,
      statusReason: entity.statusReason,
      statusNote: entity.statusNote,
      qrPayload: entity.qrPayload,
      expiresAt: entity.expiresAt,
      paidAt: entity.paidAt,
      guestSessionId: entity.guestSessionId,
      reservationPaymentId: entity.reservationPaymentId,
      createdBy: entity.createdBy,
      updatedBy: entity.updatedBy,
      createdAt: entity.createdAt,
    };
  }

  private toTodayRecord(raw: Record<string, unknown>): TodayPaymentRecord {
    return {
      id: readText(raw.id),
      visitId: readText(raw.visit_id),
      seatLabel: typeof raw.seat_label === 'string' ? raw.seat_label : '',
      partNo: Number(raw.part_no),
      partCount: Number(raw.part_count),
      amount: money(readText(raw.amount)),
      method: readText(raw.method) as PaymentMethod,
      status: readText(raw.status) as PaymentStatus,
      confirmedVia: (readOptionalText(raw.confirmed_via) as PaymentConfirmedVia | null) ?? null,
      slipTransRef: readOptionalText(raw.slip_trans_ref),
      statusReason: (readOptionalText(raw.status_reason) as PaymentStatusReason | null) ?? null,
      paidAt: readOptionalDate(raw.paid_at),
      createdAt: readDate(raw.created_at),
    };
  }

  private toPaidRecord(raw: Record<string, unknown>): IPaidPaymentRecord {
    return {
      id: readText(raw.id),
      seatLabel: readText(raw.seat_label), // the SQL COALESCEs a seat-less visit to '' (P-4)
      amount: money(readText(raw.amount)),
      method: readText(raw.method) as PaymentMethod,
      status: readText(raw.status) as PaymentStatus,
      confirmedVia: readOptionalText(raw.confirmed_via) as PaymentConfirmedVia | null,
      statusReason: readOptionalText(raw.status_reason) as PaymentStatusReason | null,
      statusNote: readOptionalText(raw.status_note),
      paidAt: readDate(raw.paid_at),
      confirmedByName: readOptionalText(raw.confirmed_by_name),
    };
  }

  private ids(rows: unknown, column: string): string[] {
    if (!Array.isArray(rows)) return [];
    return rows.map((row) => readText((row as Record<string, unknown>)[column]));
  }

  /** DR-025 style: only the slip reference unique index is this conflict. */
  private reusedSlip(error: unknown): boolean {
    if (!(error instanceof QueryFailedError)) return false;
    const driver = error.driverError as { code?: string; constraint?: string };
    return driver.code === '23505' && driver.constraint === 'payment_slip_trans_ref_key';
  }

  private staffId(): string | null {
    const userId: unknown = this.cls.get('userId');
    if (typeof userId !== 'string' || userId.length === 0) return null;
    return userId;
  }

  private get payments() {
    return this.manager.getRepository(Payment);
  }

  private get manager(): EntityManager {
    return this.txHost.tx;
  }
}
