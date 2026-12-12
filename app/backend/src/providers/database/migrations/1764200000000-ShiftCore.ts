import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * BRIEF-117 (shift-cash-close S①, P-2 + DR-059 A): creates shift and shift_payment_check from
 * docs/schema.sql §11, the one-open-shift index (I-1), the one-live-tick index, both updated_at
 * triggers, idx_shift_business_date and the shift:manage permission seed. New tables only:
 * payment, venue and every existing row are untouched. down is the exact reverse, no CASCADE.
 */
export class ShiftCore1764200000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `INSERT INTO permission (resource, action) VALUES ('shift', 'manage')
       ON CONFLICT (resource, action) DO NOTHING`,
    );
    await queryRunner.query(
      `INSERT INTO policy_permission (policy_id, permission_id)
       SELECT grant_row.policy_id, perm.id
       FROM (VALUES
         ('00000000-0000-4000-8000-0000000a0001'::uuid),
         ('00000000-0000-4000-8000-0000000a0002'::uuid)
       ) AS grant_row(policy_id)
       JOIN permission perm ON perm.resource = 'shift' AND perm.action = 'manage'
       ON CONFLICT (policy_id, permission_id) DO NOTHING`,
    );

    await queryRunner.query(`
      CREATE TABLE shift (
        id                       UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        business_date            DATE NOT NULL,
        opened_by                UUID NOT NULL REFERENCES staff_user(id),
        opened_at                TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        closed_by                UUID REFERENCES staff_user(id),
        closed_at                TIMESTAMPTZ,
        total_transfer_verified  NUMERIC(12,2),
        total_transfer_manual    NUMERIC(12,2),
        total_cash               NUMERIC(12,2),
        manual_count             INT,
        manual_unchecked         INT,
        reviewed_by              UUID REFERENCES staff_user(id),
        reviewed_at              TIMESTAMPTZ,
        note                     TEXT,
        created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        created_by               UUID REFERENCES staff_user(id),
        updated_by               UUID REFERENCES staff_user(id)
      )
    `);
    await queryRunner.query(`
      CREATE TABLE shift_payment_check (
        id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        shift_id    UUID NOT NULL REFERENCES shift(id),
        payment_id  UUID NOT NULL REFERENCES payment(id),
        checked_by  UUID NOT NULL REFERENCES staff_user(id),
        checked_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        note        TEXT,
        deleted_at  TIMESTAMPTZ,
        deleted_by  UUID REFERENCES staff_user(id),
        created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        created_by  UUID REFERENCES staff_user(id),
        updated_by  UUID REFERENCES staff_user(id)
      )
    `);

    await queryRunner.query(`CREATE INDEX idx_shift_business_date ON shift(business_date)`);
    await queryRunner.query(`CREATE UNIQUE INDEX uq_shift_one_open ON shift ((TRUE)) WHERE closed_at IS NULL`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX uq_shift_payment_check_live ON shift_payment_check (shift_id, payment_id) WHERE deleted_at IS NULL`,
    );
    await queryRunner.query(
      `CREATE TRIGGER trg_shift_updated_at BEFORE UPDATE ON shift FOR EACH ROW EXECUTE FUNCTION set_updated_at()`,
    );
    await queryRunner.query(
      `CREATE TRIGGER trg_shift_payment_check_updated_at BEFORE UPDATE ON shift_payment_check FOR EACH ROW EXECUTE FUNCTION set_updated_at()`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TRIGGER IF EXISTS trg_shift_payment_check_updated_at ON shift_payment_check`);
    await queryRunner.query(`DROP TRIGGER IF EXISTS trg_shift_updated_at ON shift`);
    await queryRunner.query(`DROP INDEX IF EXISTS uq_shift_payment_check_live`);
    await queryRunner.query(`DROP INDEX IF EXISTS uq_shift_one_open`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_shift_business_date`);
    await queryRunner.query(`DROP TABLE IF EXISTS shift_payment_check`);
    await queryRunner.query(`DROP TABLE IF EXISTS shift`);

    await queryRunner.query(
      `DELETE FROM policy_permission
       WHERE permission_id IN (
         SELECT id FROM permission WHERE resource = 'shift' AND action = 'manage'
       )`,
    );
    await queryRunner.query(`DELETE FROM permission WHERE resource = 'shift' AND action = 'manage'`);
  }
}
