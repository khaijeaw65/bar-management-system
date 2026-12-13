import { Column, Entity } from 'typeorm';
import { BaseEntity } from '../../../../common/base/base.entity.js';
import { COL } from '../../../../common/constants/sql-column.constant.js';
import type { TicketHoldStatus } from '../../domain/tickets.types.js';

/** `ticket_hold` (schema §14, ticketing T1): a guest's seats for 15 minutes and the money for them. */
@Entity('ticket_hold')
export class TicketHoldEntity extends BaseEntity {
  @Column({ type: COL.UUID })
  public eventId!: string;

  @Column({ type: COL.VARCHAR, length: 100 })
  public buyerName!: string;

  @Column({ type: COL.VARCHAR, length: 20, nullable: true })
  public buyerPhone!: string | null;

  @Column({ type: COL.TIMESTAMP })
  public consentAt!: Date;

  @Column({ type: COL.SMALLINT })
  public qty!: number;

  @Column({ type: COL.DECIMAL, precision: 12, scale: 2 })
  public unitPrice!: string;

  @Column({ type: COL.DECIMAL, precision: 12, scale: 2 })
  public amount!: string;

  @Column({ type: COL.TEXT })
  public qrPayload!: string;

  @Column({ type: COL.TIMESTAMP })
  public expiresAt!: Date;

  @Column({ type: COL.VARCHAR, length: 10, default: 'held' })
  public status!: TicketHoldStatus;

  @Column({ type: COL.VARCHAR, length: 100, nullable: true })
  public slipTransRef!: string | null;

  @Column({ type: COL.DECIMAL, precision: 12, scale: 2, nullable: true })
  public slipAmount!: string | null;

  @Column({ type: COL.TIMESTAMP, nullable: true })
  public paidAt!: Date | null;

  @Column({ type: COL.TIMESTAMP })
  public phonePurgeAt!: Date;
}
