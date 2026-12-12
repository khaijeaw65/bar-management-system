import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import { ClsService } from 'nestjs-cls';
import type { PaymentConfirmedVia, PaymentMethod } from '@bar/contracts';
import { DomainException } from '../../../../common/domain-exception.js';
import { money } from '../../../../common/money.js';
import { readOptionalText, readText } from '../../../../common/persistence/row-values.js';
import type { IVisitDeposit } from '../../domain/ports/visit-deposit.port.js';
import type { IVisitDepositRecord, VisitDepositStatus } from '../../domain/payment.types.js';

const COLUMNS = `rp.id, rp.amount::text AS amount, rp.method, rp.confirmed_via::text AS confirmed_via, rp.status`;
const BY_VISIT = `
  FROM reservation_payment rp
  JOIN reservation r ON r.id = rp.reservation_id
  WHERE r.visit_id = $1 AND rp.kind = 'deposit'
`;
const FIND_FOR_VISIT = `
  SELECT ${COLUMNS} ${BY_VISIT} AND rp.status IN ('paid', 'applied') AND rp.amount > 0
  ORDER BY rp.created_at, rp.id
  LIMIT 1
`;
// Locks reservation_payment only, never reservation: events paths lock reservation → reservation_payment,
// and checkout already holds visit (and payment) locks — locking reservation here could close a cycle.
const LOCK_FOR_VISIT = `SELECT ${COLUMNS} ${BY_VISIT} ORDER BY rp.created_at, rp.id FOR UPDATE OF rp`;
const LOCK_BY_ID = `SELECT ${COLUMNS} FROM reservation_payment rp WHERE rp.id = $1 FOR UPDATE`;
// Approved exception to NEST-50 (BRIEF-109 P-4): payments has no entity for an events table.
// updated_at is the trigger's; updated_by comes from the request's CLS user like AuditSubscriber.
const MARK_APPLIED = `
  UPDATE reservation_payment SET status = 'applied', updated_by = $2
  WHERE id = $1 AND status = 'paid'
  RETURNING id
`;

@Injectable()
export class VisitDepositTypeormAdapter implements IVisitDeposit {
  public constructor(
    private readonly txHost: TransactionHost<TransactionalAdapterTypeOrm>,
    private readonly cls: ClsService,
  ) {}

  public async findForVisit(visitId: string): Promise<IVisitDepositRecord | null> {
    const [row] = this.toRecords(await this.txHost.tx.query(FIND_FOR_VISIT, [visitId]));
    return row ?? null;
  }

  public async lockForVisit(visitId: string): Promise<IVisitDepositRecord[]> {
    return this.toRecords(await this.txHost.tx.query(LOCK_FOR_VISIT, [visitId]));
  }

  public async lockById(id: string): Promise<IVisitDepositRecord | null> {
    const [row] = this.toRecords(await this.txHost.tx.query(LOCK_BY_ID, [id]));
    return row ?? null;
  }

  /**
   * The 1-row check is the only guard against a double apply: `payment.reservation_payment_id` has no
   * unique index, so two attempts could both carry the deposit — only one may flip it to `applied`.
   */
  public async markApplied(id: string): Promise<void> {
    // node-postgres via TypeORM answers UPDATE ... RETURNING as [rows, affectedCount].
    const [rows]: [unknown[], number] = await this.txHost.tx.query(MARK_APPLIED, [id, this.staffId()]);
    if (rows.length === 1) return;
    throw new DomainException('INVALID_STATE_TRANSITION', 'สถานะมัดจำไม่ถูกต้อง', 409);
  }

  private toRecords(rows: unknown): IVisitDepositRecord[] {
    if (!Array.isArray(rows)) return [];
    return rows.map((row) => this.toRecord(row as Record<string, unknown>));
  }

  private toRecord(raw: Record<string, unknown>): IVisitDepositRecord {
    return {
      id: readText(raw.id),
      amount: money(readText(raw.amount)),
      method: readText(raw.method) as PaymentMethod,
      confirmedVia: readOptionalText(raw.confirmed_via) as PaymentConfirmedVia | null,
      status: readText(raw.status) as VisitDepositStatus,
    };
  }

  private staffId(): string | null {
    const userId: unknown = this.cls.get('userId');
    if (typeof userId !== 'string' || userId.length === 0) return null;
    return userId;
  }
}
