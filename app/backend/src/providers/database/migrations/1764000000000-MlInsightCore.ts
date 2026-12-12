import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * BRIEF-092 (ml-insight P1, DR-045): the 6 ml_* tables and their 3 indexes, copied unchanged from
 * docs/schema.sql §17. No updated_at triggers (job-written, not audited) and no permission seed
 * (insights permissions come with the API slice). guest_recommendation / customer_flag belong to
 * guest-intelligence and are not created here. down drops in reverse FK order.
 */
export class MlInsightCore1764000000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE ml_model_run (
        id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        model            VARCHAR(20) NOT NULL CHECK (model IN ('forecast', 'anomaly', 'recommendation')),
        run_date         DATE NOT NULL,                       -- business date the run is for
        version          VARCHAR(50) NOT NULL,
        status           VARCHAR(10) NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'succeeded', 'failed')),
        served           VARCHAR(10) CHECK (served IN ('model', 'baseline')),   -- NULL until succeeded; baseline when the model loses (R12)
        started_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        finished_at      TIMESTAMPTZ,
        period_start     DATE,                                -- training window
        period_end       DATE,
        metrics          JSONB,                               -- e.g. WAPE, precision, hit-rate@k
        baseline_metrics JSONB,                               -- the same metrics for the simple baseline
        error            TEXT,
        CONSTRAINT ml_run_succeeded_chk CHECK (status <> 'succeeded' OR (served IS NOT NULL AND finished_at IS NOT NULL)),
        CONSTRAINT ml_run_failed_chk    CHECK (status <> 'failed' OR error IS NOT NULL)
      )
    `);
    await queryRunner.query(`
      CREATE TABLE ml_forecast (
        run_id             UUID NOT NULL REFERENCES ml_model_run(id),
        inventory_item_id  UUID NOT NULL REFERENCES inventory_item(id),
        for_date           DATE NOT NULL,
        qty                NUMERIC(12,3) NOT NULL,
        lower              NUMERIC(12,3),
        upper              NUMERIC(12,3),
        PRIMARY KEY (run_id, inventory_item_id, for_date)
      )
    `);
    await queryRunner.query(`
      CREATE TABLE ml_busy_level (
        run_id    UUID NOT NULL REFERENCES ml_model_run(id),
        for_date  DATE NOT NULL,
        level     SMALLINT NOT NULL CHECK (level BETWEEN 1 AND 5),
        PRIMARY KEY (run_id, for_date)
      )
    `);
    await queryRunner.query(`
      CREATE TABLE ml_anomaly (
        id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        first_run_id   UUID NOT NULL REFERENCES ml_model_run(id),
        kind           VARCHAR(40) NOT NULL,
        source_type    VARCHAR(30) NOT NULL,
        source_id      UUID NOT NULL,                         -- polymorphic (see kind/source check), no FK
        business_date  DATE NOT NULL,
        facts          JSONB NOT NULL,                        -- numbers for the Thai template; no staff names
        score          NUMERIC(8,4),                          -- internal only; never in an API response
        status         VARCHAR(10) NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'seen')),
        seen_by        UUID REFERENCES staff_user(id),
        seen_at        TIMESTAMPTZ,
        created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT ml_anomaly_kind_source_chk CHECK ((kind, source_type) IN (
          ('void_comp_spike', 'shift'), ('manual_payment_share', 'shift'), ('unticked_manual_transfer', 'shift'),
          ('void_after_payment_attempt', 'order_item'), ('container_loss', 'container_open'),
          ('unmet_override', 'stock_override'), ('ticket_no_show', 'event'))),
        CONSTRAINT ml_anomaly_seen_chk CHECK ((status = 'seen') = (seen_at IS NOT NULL AND seen_by IS NOT NULL)),
        CONSTRAINT uq_ml_anomaly_source UNIQUE (kind, source_type, source_id)
      )
    `);
    await queryRunner.query(`
      CREATE TABLE ml_anomaly_staff (
        anomaly_id     UUID NOT NULL REFERENCES ml_anomaly(id) ON DELETE CASCADE,
        staff_user_id  UUID NOT NULL REFERENCES staff_user(id),
        role           VARCHAR(10) NOT NULL CHECK (role IN ('actor', 'approver')),
        PRIMARY KEY (anomaly_id, staff_user_id, role)
      )
    `);
    await queryRunner.query(`
      CREATE TABLE ml_item_pair (
        run_id      UUID NOT NULL REFERENCES ml_model_run(id),
        item_a_id   UUID NOT NULL REFERENCES menu_item(id),
        item_b_id   UUID NOT NULL REFERENCES menu_item(id),
        support     NUMERIC(6,5) NOT NULL CHECK (support BETWEEN 0 AND 1),
        confidence  NUMERIC(6,5) NOT NULL CHECK (confidence BETWEEN 0 AND 1),
        lift        NUMERIC(10,4) NOT NULL CHECK (lift >= 0),
        PRIMARY KEY (run_id, item_a_id, item_b_id),
        CHECK (item_a_id <> item_b_id)
      )
    `);

    await queryRunner.query(
      `CREATE UNIQUE INDEX uq_ml_run_succeeded ON ml_model_run(model, run_date) WHERE status = 'succeeded'`,
    );
    await queryRunner.query(
      `CREATE INDEX idx_ml_anomaly_open ON ml_anomaly(business_date DESC) WHERE status = 'new'`,
    );
    await queryRunner.query(
      `CREATE INDEX idx_ml_anomaly_status ON ml_anomaly(status, business_date DESC)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS idx_ml_anomaly_status`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_ml_anomaly_open`);
    await queryRunner.query(`DROP INDEX IF EXISTS uq_ml_run_succeeded`);

    await queryRunner.query(`DROP TABLE IF EXISTS ml_item_pair`);
    await queryRunner.query(`DROP TABLE IF EXISTS ml_anomaly_staff`);
    await queryRunner.query(`DROP TABLE IF EXISTS ml_anomaly`);
    await queryRunner.query(`DROP TABLE IF EXISTS ml_busy_level`);
    await queryRunner.query(`DROP TABLE IF EXISTS ml_forecast`);
    await queryRunner.query(`DROP TABLE IF EXISTS ml_model_run`);
  }
}
