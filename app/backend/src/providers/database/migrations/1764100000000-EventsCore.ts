import type { MigrationInterface, QueryRunner } from 'typeorm';

const EVENTS_TRIGGERS = ['venue_profile', 'venue_photo', 'event_category', 'reservation', 'event', 'reservation_payment'];

/**
 * BRIEF-093 (events E①, P-1…P-3): every table of docs/schema.sql §13, payment_refund,
 * payment.reservation_payment_id + its FK, the three venue booking columns, their indexes and
 * updated_at triggers, the event_category and venue_profile seeds, and the events permission seed.
 * Later slices (bookings, requests, deposits, tickets) add code only.
 * down is the exact reverse and uses no CASCADE: a later migration with an FK into these tables
 * is reverted first, and existing payment rows keep their data (MIG-1).
 */
export class EventsCore1764100000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await this.seedPermissions(queryRunner);

    // Existing venue rows take the defaults (MIG-2).
    await queryRunner.query(`
      ALTER TABLE venue
        ADD COLUMN booking_show_before_min INT NOT NULL DEFAULT 60,
        ADD COLUMN deposit_per_head NUMERIC(12,2),
        ADD COLUMN booking_horizon_months INT NOT NULL DEFAULT 6`);

    await this.createProfileTables(queryRunner);
    await this.createReservationTables(queryRunner);
    await this.createPaymentTables(queryRunner);

    await queryRunner.query(`CREATE UNIQUE INDEX uq_venue_profile_single ON venue_profile ((TRUE))`);
    await queryRunner.query(`CREATE UNIQUE INDEX uq_event_category_name_active ON event_category (lower(trim(name))) WHERE is_active`);
    await queryRunner.query(`CREATE INDEX idx_venue_photo_active ON venue_photo(sort_order) WHERE deleted_at IS NULL`);
    await queryRunner.query(`CREATE INDEX idx_reservation_starts ON reservation(starts_at)`);
    await queryRunner.query(`CREATE INDEX idx_reservation_purge ON reservation(phone_purge_at) WHERE guest_phone IS NOT NULL`);
    await queryRunner.query(`CREATE INDEX idx_event_starts ON event(starts_at)`);

    for (const table of EVENTS_TRIGGERS) {
      await queryRunner.query(
        `CREATE TRIGGER trg_${table}_updated_at BEFORE UPDATE ON ${table} FOR EACH ROW EXECUTE FUNCTION set_updated_at()`,
      );
    }

    await queryRunner.query(
      `INSERT INTO event_category (name, sort_order) VALUES ('Live', 1), ('DJ', 2), ('ธีมไนท์', 3), ('ดูบอล', 4)`,
    );
    // The fallback name is used only on a database with no venue (CI) — P-2.
    await queryRunner.query(
      `INSERT INTO venue_profile (name)
       SELECT COALESCE((SELECT name FROM venue ORDER BY created_at, id LIMIT 1), 'ร้านของฉัน')`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const table of [...EVENTS_TRIGGERS].reverse()) {
      await queryRunner.query(`DROP TRIGGER IF EXISTS trg_${table}_updated_at ON ${table}`);
    }

    await queryRunner.query(`DROP INDEX IF EXISTS idx_event_starts`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_reservation_purge`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_reservation_starts`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_venue_photo_active`);
    await queryRunner.query(`DROP INDEX IF EXISTS uq_event_category_name_active`);
    await queryRunner.query(`DROP INDEX IF EXISTS uq_venue_profile_single`);

    await queryRunner.query(`ALTER TABLE payment DROP CONSTRAINT IF EXISTS payment_reservation_payment_fk`);
    await queryRunner.query(`ALTER TABLE payment DROP COLUMN IF EXISTS reservation_payment_id`);
    await queryRunner.query(`DROP TABLE IF EXISTS payment_refund`);
    await queryRunner.query(`DROP TABLE IF EXISTS reservation_payment`);
    await queryRunner.query(`DROP TABLE IF EXISTS event`);
    await queryRunner.query(`DROP TABLE IF EXISTS reservation_seat`);
    await queryRunner.query(`DROP TABLE IF EXISTS reservation`);
    await queryRunner.query(`DROP TABLE IF EXISTS event_category`);
    await queryRunner.query(`DROP TABLE IF EXISTS venue_photo`);
    await queryRunner.query(`DROP TABLE IF EXISTS venue_profile`);

    await queryRunner.query(`
      ALTER TABLE venue
        DROP COLUMN IF EXISTS booking_horizon_months,
        DROP COLUMN IF EXISTS deposit_per_head,
        DROP COLUMN IF EXISTS booking_show_before_min`);

    await queryRunner.query(
      `DELETE FROM policy_permission
       WHERE permission_id IN (
         SELECT id FROM permission WHERE (resource, action) IN (('event', 'manage'), ('reservation', 'write'))
       )`,
    );
    await queryRunner.query(
      `DELETE FROM permission WHERE (resource, action) IN (('event', 'manage'), ('reservation', 'write'))`,
    );
  }

  private async seedPermissions(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `INSERT INTO permission (resource, action) VALUES ('event', 'manage'), ('reservation', 'write')
       ON CONFLICT (resource, action) DO NOTHING`,
    );
    await queryRunner.query(
      `INSERT INTO policy_permission (policy_id, permission_id)
       SELECT grant_row.policy_id, perm.id
       FROM (VALUES
         ('00000000-0000-4000-8000-0000000a0001'::uuid, 'event', 'manage'),
         ('00000000-0000-4000-8000-0000000a0002'::uuid, 'event', 'manage'),
         ('00000000-0000-4000-8000-0000000a0001'::uuid, 'reservation', 'write'),
         ('00000000-0000-4000-8000-0000000a0002'::uuid, 'reservation', 'write'),
         ('00000000-0000-4000-8000-0000000a0003'::uuid, 'reservation', 'write')
       ) AS grant_row(policy_id, resource, action)
       JOIN permission perm ON perm.resource = grant_row.resource AND perm.action = grant_row.action
       ON CONFLICT (policy_id, permission_id) DO NOTHING`,
    );
  }

  private async createProfileTables(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE venue_profile (
        id                 UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        name               VARCHAR(200) NOT NULL,
        tagline            VARCHAR(200),
        about_text         TEXT,
        cover_photo_key    VARCHAR(500),
        address            TEXT,
        map_url            VARCHAR(500),
        phone              VARCHAR(20),
        line_oa_url        VARCHAR(500),
        email              VARCHAR(200),
        socials            JSONB,
        hours              JSONB,
        getting_here_note  TEXT,
        privacy_notice     TEXT,
        created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        created_by         UUID REFERENCES staff_user(id),
        updated_by         UUID REFERENCES staff_user(id)
      )`);

    await queryRunner.query(`
      CREATE TABLE venue_photo (
        id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        photo_key   VARCHAR(500) NOT NULL,
        sort_order  SMALLINT NOT NULL,
        deleted_at  TIMESTAMPTZ,
        deleted_by  UUID REFERENCES staff_user(id),
        created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        created_by  UUID REFERENCES staff_user(id),
        updated_by  UUID REFERENCES staff_user(id)
      )`);

    await queryRunner.query(`
      CREATE TABLE event_category (
        id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        name        VARCHAR(50) NOT NULL,
        sort_order  SMALLINT NOT NULL DEFAULT 0,
        is_active   BOOLEAN NOT NULL DEFAULT TRUE,
        created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        created_by  UUID REFERENCES staff_user(id),
        updated_by  UUID REFERENCES staff_user(id)
      )`);
  }

  private async createReservationTables(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE reservation (
        id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        scope           VARCHAR(10) NOT NULL CHECK (scope IN ('seats', 'whole_bar')),
        source          VARCHAR(10) NOT NULL CHECK (source IN ('staff', 'guest')),
        starts_at       TIMESTAMPTZ NOT NULL,
        release_at      TIMESTAMPTZ,
        ends_at         TIMESTAMPTZ,
        guest_name      VARCHAR(100) NOT NULL,
        guest_phone     VARCHAR(20),
        headcount       SMALLINT NOT NULL CHECK (headcount > 0),
        note            TEXT,
        consent_at      TIMESTAMPTZ,
        status          VARCHAR(10) NOT NULL DEFAULT 'booked'
                        CHECK (status IN ('requested', 'booked', 'arrived', 'released', 'cancelled', 'declined')),
        visit_id        UUID REFERENCES visit(id),
        phone_purge_at  TIMESTAMPTZ,
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        created_by      UUID REFERENCES staff_user(id),
        updated_by      UUID REFERENCES staff_user(id)
      )`);

    await queryRunner.query(`
      CREATE TABLE reservation_seat (
        reservation_id  UUID NOT NULL REFERENCES reservation(id),
        table_seat_id   UUID NOT NULL REFERENCES table_seat(id),
        PRIMARY KEY (reservation_id, table_seat_id)
      )`);

    await queryRunner.query(`
      CREATE TABLE event (
        id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        kind              VARCHAR(10) NOT NULL CHECK (kind IN ('ticketed', 'open', 'private')),
        category_id       UUID REFERENCES event_category(id),
        title             VARCHAR(200) NOT NULL,
        poster_key        VARCHAR(500),
        description       TEXT,
        starts_at         TIMESTAMPTZ NOT NULL,
        ends_at           TIMESTAMPTZ NOT NULL,
        performer         VARCHAR(200),
        performer_fee     NUMERIC(12,2),
        ticket_price      NUMERIC(12,2),
        capacity          INT,
        early_bird_price  NUMERIC(12,2),
        early_bird_until  TIMESTAMPTZ,
        max_per_order     INT NOT NULL DEFAULT 6,
        max_per_phone     INT NOT NULL DEFAULT 10,
        status            VARCHAR(10) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'cancelled')),
        reservation_id    UUID REFERENCES reservation(id),
        created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        created_by        UUID REFERENCES staff_user(id),
        updated_by        UUID REFERENCES staff_user(id)
      )`);
  }

  private async createPaymentTables(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE reservation_payment (
        id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        reservation_id  UUID NOT NULL REFERENCES reservation(id),
        kind            VARCHAR(10) NOT NULL CHECK (kind IN ('deposit', 'fee')),
        amount          NUMERIC(12,2) NOT NULL CHECK (amount >= 0),
        method          VARCHAR(10) NOT NULL CHECK (method IN ('promptpay', 'cash')),
        status          VARCHAR(10) NOT NULL DEFAULT 'pending'
                        CHECK (status IN ('pending', 'paid', 'applied', 'refunded', 'forfeited')),
        qr_payload      TEXT,
        slip_trans_ref  VARCHAR(100),
        confirmed_via   payment_confirmed_via,
        paid_at         TIMESTAMPTZ,
        resolved_by     UUID REFERENCES staff_user(id),
        resolved_note   TEXT,
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        created_by      UUID REFERENCES staff_user(id),
        updated_by      UUID REFERENCES staff_user(id),
        UNIQUE (reservation_id, kind),
        CONSTRAINT chk_reservation_payment_applied CHECK (status <> 'applied' OR kind = 'deposit')
      )`);

    await queryRunner.query(`
      CREATE TABLE payment_refund (
        id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        payment_id  UUID NOT NULL REFERENCES payment(id),
        amount      NUMERIC(12,2) NOT NULL CHECK (amount > 0),
        method      VARCHAR(10) NOT NULL CHECK (method IN ('transfer', 'cash')),
        note        TEXT,
        created_by  UUID REFERENCES staff_user(id),
        created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )`);

    await queryRunner.query(`ALTER TABLE payment ADD COLUMN reservation_payment_id UUID`);
    await queryRunner.query(`
      ALTER TABLE payment ADD CONSTRAINT payment_reservation_payment_fk
        FOREIGN KEY (reservation_payment_id) REFERENCES reservation_payment(id)`);
  }
}
