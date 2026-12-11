import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * BRIEF-085 (stock P1 + P4): the whole stock schema from docs/schema.sql §5, its indexes and
 * updated_at triggers, venue.loss_threshold_pct, and the inventory permission seed.
 * inventory_item_default_supplier_fk is left to purchasing: the supplier table does not exist yet.
 * Order: seed, column, enums, tables + indexes, triggers; down is the exact reverse (BRIEF-085 P-4).
 */
export class StockCore1763700000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `INSERT INTO permission (resource, action) VALUES ('inventory', 'manage'), ('inventory', 'open_container')
       ON CONFLICT (resource, action) DO NOTHING`,
    );
    await queryRunner.query(
      `INSERT INTO policy_permission (policy_id, permission_id)
       SELECT grant_row.policy_id, perm.id
       FROM (VALUES
         ('00000000-0000-4000-8000-0000000a0001'::uuid, 'manage'),
         ('00000000-0000-4000-8000-0000000a0002'::uuid, 'manage'),
         ('00000000-0000-4000-8000-0000000a0001'::uuid, 'open_container'),
         ('00000000-0000-4000-8000-0000000a0002'::uuid, 'open_container'),
         ('00000000-0000-4000-8000-0000000a0003'::uuid, 'open_container')
       ) AS grant_row(policy_id, action)
       JOIN permission perm ON perm.resource = 'inventory' AND perm.action = grant_row.action
       ON CONFLICT (policy_id, permission_id) DO NOTHING`,
    );

    // Existing venue rows take the default (MIG-2).
    await queryRunner.query(`ALTER TABLE venue ADD COLUMN loss_threshold_pct NUMERIC(5,2) NOT NULL DEFAULT 10`);

    await queryRunner.query(`CREATE TYPE inv_category AS ENUM ('A', 'B', 'C')`);
    await queryRunner.query(
      `CREATE TYPE inv_tx_type AS ENUM ('opening', 'purchase', 'usage', 'cancel', 'waste', 'adjustment', 'count', 'loss')`,
    );

    await queryRunner.query(`
      CREATE TABLE inventory_item (
        id                   UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        name                 VARCHAR(200) NOT NULL,
        category             inv_category NOT NULL DEFAULT 'C',
        unit                 VARCHAR(10) NOT NULL CHECK (unit IN ('ml', 'piece', 'portion')),
        container_name       VARCHAR(50),
        container_size       NUMERIC(12,3),
        quantity_on_hand     NUMERIC(12,3) NOT NULL DEFAULT 0,
        low_stock_threshold  NUMERIC(12,3),
        auto_86_enabled      BOOLEAN NOT NULL,
        default_supplier_id  UUID,
        purchase_unit        VARCHAR(50),
        units_per_purchase   NUMERIC(12,3),
        average_cost         NUMERIC(12,4),
        is_active            BOOLEAN NOT NULL DEFAULT TRUE,
        created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        created_by           UUID REFERENCES staff_user(id),
        updated_by           UUID REFERENCES staff_user(id)
      )`);

    await queryRunner.query(`
      CREATE TABLE menu_variant_ingredient (
        id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        menu_item_variant_id  UUID NOT NULL REFERENCES menu_item_variant(id),
        inventory_item_id     UUID NOT NULL REFERENCES inventory_item(id),
        quantity_used         NUMERIC(12,3) NOT NULL,
        UNIQUE (menu_item_variant_id, inventory_item_id)
      )`);

    await queryRunner.query(`
      CREATE TABLE inventory_transaction (
        id                 UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        inventory_item_id  UUID NOT NULL REFERENCES inventory_item(id),
        tx_type            inv_tx_type NOT NULL,
        delta_quantity     NUMERIC(12,3) NOT NULL,
        reason             VARCHAR(50),
        unit_cost_snapshot NUMERIC(12,4),
        reference_type     VARCHAR(100),
        reference_id       UUID,
        notes              TEXT,
        created_by         UUID REFERENCES staff_user(id),
        created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )`);

    await queryRunner.query(`
      CREATE TABLE restock_request (
        id                 UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        inventory_item_id  UUID NOT NULL REFERENCES inventory_item(id),
        notes              TEXT,
        status             VARCHAR(50) NOT NULL DEFAULT 'pending',
        created_by         UUID REFERENCES staff_user(id),
        created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_by         UUID REFERENCES staff_user(id)
      )`);

    await queryRunner.query(`
      CREATE TABLE container_open (
        id                       UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        inventory_item_id        UUID NOT NULL REFERENCES inventory_item(id),
        opened_by                UUID NOT NULL REFERENCES staff_user(id),
        opened_at                TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        client_key               UUID NOT NULL UNIQUE,
        container_size_snapshot  NUMERIC(12,3) NOT NULL,
        used_since_previous      NUMERIC(12,3),
        missing                  NUMERIC(12,3),
        missing_pct              NUMERIC(6,2),
        over_threshold           BOOLEAN NOT NULL DEFAULT FALSE,
        sold_beyond              BOOLEAN NOT NULL DEFAULT FALSE,
        undone_at                TIMESTAMPTZ
      )`);

    await queryRunner.query(`
      CREATE TABLE loss_explanation (
        id                 UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        container_open_id  UUID NOT NULL REFERENCES container_open(id),
        qty                NUMERIC(12,3) NOT NULL CHECK (qty > 0),
        reason             VARCHAR(50) NOT NULL,
        note               TEXT,
        created_by         UUID NOT NULL REFERENCES staff_user(id),
        created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )`);

    await queryRunner.query(`
      CREATE TABLE stock_override (
        id                 UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        inventory_item_id  UUID NOT NULL REFERENCES inventory_item(id),
        menu_item_id       UUID NOT NULL REFERENCES menu_item(id),
        staff_id           UUID NOT NULL REFERENCES staff_user(id),
        created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        system_qty         NUMERIC(12,3) NOT NULL,
        claimed_qty        NUMERIC(12,3),
        cleared_at         TIMESTAMPTZ,
        status             VARCHAR(10) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'met', 'unmet')),
        unmet_qty          NUMERIC(12,3),
        resolved_by_type   VARCHAR(20) CHECK (resolved_by_type IN ('container_open', 'count')),
        resolved_by_id     UUID,
        checked_by         UUID REFERENCES staff_user(id),
        checked_at         TIMESTAMPTZ,
        check_note         TEXT
      )`);

    await queryRunner.query(`
      CREATE TABLE stock_count (
        id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        status        VARCHAR(10) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'submitted', 'confirmed')),
        counted_by    UUID NOT NULL REFERENCES staff_user(id),
        submitted_at  TIMESTAMPTZ,
        confirmed_by  UUID REFERENCES staff_user(id),
        confirmed_at  TIMESTAMPTZ,
        created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )`);

    await queryRunner.query(`
      CREATE TABLE stock_count_line (
        count_id           UUID NOT NULL REFERENCES stock_count(id),
        inventory_item_id  UUID NOT NULL REFERENCES inventory_item(id),
        counted_qty        NUMERIC(12,3),
        system_qty         NUMERIC(12,3),
        PRIMARY KEY (count_id, inventory_item_id)
      )`);

    await queryRunner.query(
      `CREATE UNIQUE INDEX uq_inventory_item_name_active ON inventory_item (lower(trim(name))) WHERE is_active`,
    );
    await queryRunner.query(`CREATE INDEX idx_inv_tx_item ON inventory_transaction(inventory_item_id, created_at)`);
    await queryRunner.query(`CREATE INDEX idx_inv_tx_reference ON inventory_transaction(reference_type, reference_id)`);
    await queryRunner.query(`CREATE INDEX idx_restock_item ON restock_request(inventory_item_id)`);
    await queryRunner.query(`CREATE INDEX idx_restock_status ON restock_request(status)`);
    await queryRunner.query(`CREATE INDEX idx_container_open_item ON container_open(inventory_item_id, opened_at DESC)`);
    await queryRunner.query(
      `CREATE INDEX idx_stock_override_item ON stock_override(inventory_item_id) WHERE cleared_at IS NULL`,
    );
    await queryRunner.query(`CREATE UNIQUE INDEX uq_stock_count_one_draft ON stock_count ((TRUE)) WHERE status = 'draft'`);

    await queryRunner.query(
      `CREATE TRIGGER trg_inventory_item_updated_at BEFORE UPDATE ON inventory_item FOR EACH ROW EXECUTE FUNCTION set_updated_at()`,
    );
    await queryRunner.query(
      `CREATE TRIGGER trg_restock_request_updated_at BEFORE UPDATE ON restock_request FOR EACH ROW EXECUTE FUNCTION set_updated_at()`,
    );
    await queryRunner.query(
      `CREATE TRIGGER trg_stock_count_updated_at BEFORE UPDATE ON stock_count FOR EACH ROW EXECUTE FUNCTION set_updated_at()`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TRIGGER IF EXISTS trg_stock_count_updated_at ON stock_count`);
    await queryRunner.query(`DROP TRIGGER IF EXISTS trg_restock_request_updated_at ON restock_request`);
    await queryRunner.query(`DROP TRIGGER IF EXISTS trg_inventory_item_updated_at ON inventory_item`);

    await queryRunner.query(`DROP TABLE IF EXISTS stock_count_line`);
    await queryRunner.query(`DROP TABLE IF EXISTS stock_count`);
    await queryRunner.query(`DROP TABLE IF EXISTS stock_override`);
    await queryRunner.query(`DROP TABLE IF EXISTS loss_explanation`);
    await queryRunner.query(`DROP TABLE IF EXISTS container_open`);
    await queryRunner.query(`DROP TABLE IF EXISTS restock_request`);
    await queryRunner.query(`DROP TABLE IF EXISTS inventory_transaction`);
    await queryRunner.query(`DROP TABLE IF EXISTS menu_variant_ingredient`);
    await queryRunner.query(`DROP TABLE IF EXISTS inventory_item`);

    await queryRunner.query(`DROP TYPE IF EXISTS inv_tx_type`);
    await queryRunner.query(`DROP TYPE IF EXISTS inv_category`);

    await queryRunner.query(`ALTER TABLE venue DROP COLUMN IF EXISTS loss_threshold_pct`);

    await queryRunner.query(
      `DELETE FROM policy_permission
       WHERE permission_id IN (
         SELECT id FROM permission WHERE resource = 'inventory' AND action IN ('manage', 'open_container')
       )`,
    );
    await queryRunner.query(
      `DELETE FROM permission WHERE resource = 'inventory' AND action IN ('manage', 'open_container')`,
    );
  }
}
