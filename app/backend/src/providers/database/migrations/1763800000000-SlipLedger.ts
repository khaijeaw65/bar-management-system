import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * BRIEF-089 (DR-041 Option A): the slip ledger — one row per spent transfer slip, across every owner.
 * Back-fills every bill that already holds a slip reference, whatever its status: a refunded bill keeps its slip spent.
 * Append-only, no audit columns, so no updated_at trigger.
 */
export class SlipLedger1763800000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE used_slip (
        slip_trans_ref  VARCHAR(100) PRIMARY KEY,
        owner_type      VARCHAR(30) NOT NULL CHECK (owner_type IN ('payment', 'reservation_payment', 'ticket_hold')),
        owner_id        UUID NOT NULL,
        used_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await queryRunner.query(`
      INSERT INTO used_slip (slip_trans_ref, owner_type, owner_id, used_at)
      SELECT slip_trans_ref, 'payment', id, COALESCE(paid_at, created_at)
      FROM payment
      WHERE slip_trans_ref IS NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE used_slip`);
  }
}
