import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import { QueryFailedError } from 'typeorm';
import { DomainException } from '../../../../common/domain-exception.js';
import type { ISlipLedger, SpentSlip } from '../../domain/ports/slip-ledger.port.js';

// No ON CONFLICT: the primary-key violation is the "already spent" signal, and it aborts the owner's transaction.
const INSERT_USED_SLIP = `INSERT INTO used_slip (slip_trans_ref, owner_type, owner_id) VALUES ($1, $2, $3)`;
const USED_SLIP_KEY = 'used_slip_pkey';

@Injectable()
export class SlipLedgerTypeormRepository implements ISlipLedger {
  public constructor(private readonly txHost: TransactionHost<TransactionalAdapterTypeOrm>) {}

  public async spend(slip: SpentSlip): Promise<void> {
    try {
      await this.txHost.tx.query(INSERT_USED_SLIP, [slip.transRef, slip.ownerType, slip.ownerId]);
    } catch (error) {
      if (this.isSpent(error)) throw new DomainException('SLIP_ALREADY_USED', 'สลิปนี้ใช้แล้ว', 409);
      throw error;
    }
  }

  private isSpent(error: unknown): boolean {
    if (!(error instanceof QueryFailedError)) return false;
    const driver = error.driverError as { code?: string; constraint?: string };
    return driver.code === '23505' && driver.constraint === USED_SLIP_KEY;
  }
}
