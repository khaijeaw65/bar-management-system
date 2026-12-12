import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * BRIEF-122 (expenses-pnl F①, P-1 + P-2): creates expense_category, expense and recurring_expense from
 * docs/schema.sql §12 (with the soft-delete columns), idx_expense_incurred, the 3 updated_at triggers,
 * the 7 seeded categories (one system category) and the finance:manage seed for the Owner policy only.
 * New tables only: no existing row is changed. down is the exact reverse.
 */
export class FinanceCore1764300000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `INSERT INTO permission (resource, action) VALUES ('finance', 'manage')
       ON CONFLICT (resource, action) DO NOTHING`,
    );
    await queryRunner.query(
      `INSERT INTO policy_permission (policy_id, permission_id)
       SELECT '00000000-0000-4000-8000-0000000a0001'::uuid, perm.id
       FROM permission perm
       WHERE perm.resource = 'finance' AND perm.action = 'manage'
       ON CONFLICT (policy_id, permission_id) DO NOTHING`,
    );

    await queryRunner.query(`
      CREATE TABLE expense_category (
        id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        name        VARCHAR(100) NOT NULL,
        sort_order  SMALLINT NOT NULL DEFAULT 0,
        is_active   BOOLEAN NOT NULL DEFAULT TRUE,
        is_system   BOOLEAN NOT NULL DEFAULT FALSE,
        deleted_at  TIMESTAMPTZ,
        deleted_by  UUID REFERENCES staff_user(id),
        created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        created_by  UUID REFERENCES staff_user(id),
        updated_by  UUID REFERENCES staff_user(id)
      )
    `);
    await queryRunner.query(`
      CREATE TABLE expense (
        id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        category_id  UUID NOT NULL REFERENCES expense_category(id),
        amount       NUMERIC(12,2) NOT NULL,
        incurred_on  DATE NOT NULL,
        note         TEXT,
        source       VARCHAR(10) NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'event', 'payroll')),
        source_id    UUID,
        deleted_at   TIMESTAMPTZ,
        deleted_by   UUID REFERENCES staff_user(id),
        created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        created_by   UUID REFERENCES staff_user(id),
        updated_by   UUID REFERENCES staff_user(id)
      )
    `);
    await queryRunner.query(`
      CREATE TABLE recurring_expense (
        id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        category_id   UUID NOT NULL REFERENCES expense_category(id),
        name          VARCHAR(200) NOT NULL,
        amount        NUMERIC(12,2) NOT NULL,
        active_from   DATE NOT NULL,
        active_until  DATE,
        created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        created_by    UUID REFERENCES staff_user(id),
        updated_by    UUID REFERENCES staff_user(id)
      )
    `);

    await queryRunner.query(`CREATE INDEX idx_expense_incurred ON expense(incurred_on)`);
    await queryRunner.query(
      `CREATE TRIGGER trg_expense_category_updated_at BEFORE UPDATE ON expense_category FOR EACH ROW EXECUTE FUNCTION set_updated_at()`,
    );
    await queryRunner.query(
      `CREATE TRIGGER trg_expense_updated_at BEFORE UPDATE ON expense FOR EACH ROW EXECUTE FUNCTION set_updated_at()`,
    );
    await queryRunner.query(
      `CREATE TRIGGER trg_recurring_expense_updated_at BEFORE UPDATE ON recurring_expense FOR EACH ROW EXECUTE FUNCTION set_updated_at()`,
    );

    await queryRunner.query(
      `INSERT INTO expense_category (name, sort_order, is_system) VALUES
         ('ค่าเช่า', 1, false),
         ('ค่าแรง', 2, false),
         ('ค่าน้ำค่าไฟ', 3, false),
         ('ค่านักดนตรี', 4, false),
         ('ค่าซ่อม', 5, false),
         ('วัตถุดิบไม่นับสต็อก', 6, true),
         ('อื่นๆ', 7, false)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS recurring_expense`);
    await queryRunner.query(`DROP TABLE IF EXISTS expense`);
    await queryRunner.query(`DROP TABLE IF EXISTS expense_category`);

    await queryRunner.query(
      `DELETE FROM policy_permission
       WHERE permission_id IN (
         SELECT id FROM permission WHERE resource = 'finance' AND action = 'manage'
       )`,
    );
    await queryRunner.query(`DELETE FROM permission WHERE resource = 'finance' AND action = 'manage'`);
  }
}
