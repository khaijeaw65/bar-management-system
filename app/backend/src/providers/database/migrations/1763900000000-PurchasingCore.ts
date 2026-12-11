import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * BRIEF-091 (purchasing P1-P3 + DR-049): creates the 5 purchasing tables from docs/schema.sql §6,
 * sequence purchase_order_no_seq, inventory_item_default_supplier_fk, 6 indexes, 3 updated_at triggers,
 * and the purchasing:manage permission seed.
 */
export class PurchasingCore1763900000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `INSERT INTO permission (resource, action) VALUES ('purchasing', 'manage')
       ON CONFLICT (resource, action) DO NOTHING`,
    );
    await queryRunner.query(
      `INSERT INTO policy_permission (policy_id, permission_id)
       SELECT grant_row.policy_id, perm.id
       FROM (VALUES
         ('00000000-0000-4000-8000-0000000a0001'::uuid),
         ('00000000-0000-4000-8000-0000000a0002'::uuid)
       ) AS grant_row(policy_id)
       JOIN permission perm ON perm.resource = 'purchasing' AND perm.action = 'manage'
       ON CONFLICT (policy_id, permission_id) DO NOTHING`,
    );

    await queryRunner.query(`CREATE SEQUENCE purchase_order_no_seq`);

    await queryRunner.query(`
      CREATE TABLE supplier (
        id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        name          VARCHAR(200) NOT NULL,
        contact_name  VARCHAR(200),
        phone         VARCHAR(20),
        line_id       VARCHAR(100),
        credit_days   INT NOT NULL DEFAULT 0,
        note          TEXT,
        is_active     BOOLEAN NOT NULL DEFAULT TRUE,
        created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        created_by    UUID REFERENCES staff_user(id),
        updated_by    UUID REFERENCES staff_user(id)
      )`);

    await queryRunner.query(`
      ALTER TABLE inventory_item ADD CONSTRAINT inventory_item_default_supplier_fk
        FOREIGN KEY (default_supplier_id) REFERENCES supplier(id)`);

    await queryRunner.query(`
      CREATE TABLE purchase_order (
        id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        po_no        VARCHAR(20) NOT NULL UNIQUE,
        supplier_id  UUID NOT NULL REFERENCES supplier(id),
        status       VARCHAR(15) NOT NULL DEFAULT 'draft'
                     CHECK (status IN ('draft', 'sent', 'received', 'closed_short', 'cancelled')),
        sent_at      TIMESTAMPTZ,
        note         TEXT,
        created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        created_by   UUID REFERENCES staff_user(id),
        updated_by   UUID REFERENCES staff_user(id)
      )`);

    await queryRunner.query(`
      CREATE TABLE purchase_order_line (
        id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        po_id               UUID NOT NULL REFERENCES purchase_order(id),
        line_no             SMALLINT NOT NULL,
        inventory_item_id   UUID NOT NULL REFERENCES inventory_item(id),
        qty_purchase_units  NUMERIC(12,3) NOT NULL,
        expected_unit_cost  NUMERIC(12,2),
        UNIQUE (po_id, line_no)
      )`);

    await queryRunner.query(`
      CREATE TABLE stock_receipt (
        id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        client_key      UUID NOT NULL UNIQUE,
        source          VARCHAR(10) NOT NULL CHECK (source IN ('po', 'cash_buy')),
        po_id           UUID REFERENCES purchase_order(id),
        supplier_id     UUID REFERENCES supplier(id),
        received_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        total           NUMERIC(12,2) NOT NULL,
        payment_method  VARCHAR(10) NOT NULL CHECK (payment_method IN ('transfer', 'cash')),
        paid            BOOLEAN NOT NULL DEFAULT FALSE,
        due_date        DATE,
        paid_at         TIMESTAMPTZ,
        photo_key       VARCHAR(500),
        cancelled_at    TIMESTAMPTZ,
        cancelled_by    UUID REFERENCES staff_user(id),
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        created_by      UUID REFERENCES staff_user(id),
        updated_by      UUID REFERENCES staff_user(id)
      )`);

    await queryRunner.query(`
      CREATE TABLE stock_receipt_line (
        id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        receipt_id          UUID NOT NULL REFERENCES stock_receipt(id),
        line_no             SMALLINT NOT NULL,
        inventory_item_id   UUID REFERENCES inventory_item(id),
        description         VARCHAR(200) NOT NULL,
        qty_purchase_units  NUMERIC(12,3),
        qty_base_units      NUMERIC(12,3),
        line_total          NUMERIC(12,2) NOT NULL,
        unit_cost_base      NUMERIC(12,4),
        is_expense          BOOLEAN NOT NULL DEFAULT FALSE,
        over_ordered        BOOLEAN NOT NULL DEFAULT FALSE,
        UNIQUE (receipt_id, line_no)
      )`);

    await queryRunner.query(`CREATE UNIQUE INDEX uq_supplier_name_active ON supplier (lower(trim(name))) WHERE is_active`);
    await queryRunner.query(`CREATE INDEX idx_po_supplier ON purchase_order(supplier_id)`);
    await queryRunner.query(`CREATE INDEX idx_po_line_po ON purchase_order_line(po_id)`);
    await queryRunner.query(`CREATE INDEX idx_receipt_po ON stock_receipt(po_id) WHERE po_id IS NOT NULL`);
    await queryRunner.query(
      `CREATE INDEX idx_receipt_unpaid ON stock_receipt(due_date) WHERE paid = FALSE AND cancelled_at IS NULL`,
    );
    await queryRunner.query(`CREATE INDEX idx_receipt_line ON stock_receipt_line(receipt_id)`);

    await queryRunner.query(
      `CREATE TRIGGER trg_supplier_updated_at BEFORE UPDATE ON supplier FOR EACH ROW EXECUTE FUNCTION set_updated_at()`,
    );
    await queryRunner.query(
      `CREATE TRIGGER trg_purchase_order_updated_at BEFORE UPDATE ON purchase_order FOR EACH ROW EXECUTE FUNCTION set_updated_at()`,
    );
    await queryRunner.query(
      `CREATE TRIGGER trg_stock_receipt_updated_at BEFORE UPDATE ON stock_receipt FOR EACH ROW EXECUTE FUNCTION set_updated_at()`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TRIGGER IF EXISTS trg_stock_receipt_updated_at ON stock_receipt`);
    await queryRunner.query(`DROP TRIGGER IF EXISTS trg_purchase_order_updated_at ON purchase_order`);
    await queryRunner.query(`DROP TRIGGER IF EXISTS trg_supplier_updated_at ON supplier`);

    await queryRunner.query(`DROP INDEX IF EXISTS idx_receipt_line`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_receipt_unpaid`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_receipt_po`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_po_line_po`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_po_supplier`);
    await queryRunner.query(`DROP INDEX IF EXISTS uq_supplier_name_active`);

    await queryRunner.query(`DROP TABLE IF EXISTS stock_receipt_line`);
    await queryRunner.query(`DROP TABLE IF EXISTS stock_receipt`);
    await queryRunner.query(`DROP TABLE IF EXISTS purchase_order_line`);
    await queryRunner.query(`DROP TABLE IF EXISTS purchase_order`);
    await queryRunner.query(`ALTER TABLE inventory_item DROP CONSTRAINT IF EXISTS inventory_item_default_supplier_fk`);
    await queryRunner.query(`DROP TABLE IF EXISTS supplier`);

    await queryRunner.query(`DROP SEQUENCE IF EXISTS purchase_order_no_seq`);

    await queryRunner.query(
      `DELETE FROM policy_permission
       WHERE permission_id IN (
         SELECT id FROM permission WHERE resource = 'purchasing' AND action = 'manage'
       )`,
    );
    await queryRunner.query(`DELETE FROM permission WHERE resource = 'purchasing' AND action = 'manage'`);
  }
}
