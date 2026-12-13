import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * BRIEF-140 (ticketing T①, P-1 + P-2): ticket_hold and ticket exactly as docs/schema.sql §14, the
 * ticket_hold updated_at trigger (ticket has no updated_at: a ticket only ever gains its check-in), and
 * the ticket:check_in seed for the Owner, Manager and Staff policies.
 * New tables only: no existing row is changed. down is the exact reverse and uses no CASCADE (MIG-1).
 */
export class TicketingCore1764500000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await this.seedPermission(queryRunner);

    // Ticket money lives on the hold, not on payment (T1). No expiry job: capacity counts holds with expires_at > now() (T3).
    await queryRunner.query(`
      CREATE TABLE ticket_hold (
        id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        event_id        UUID NOT NULL REFERENCES event(id),
        buyer_name      VARCHAR(100) NOT NULL,
        buyer_phone     VARCHAR(20),
        consent_at      TIMESTAMPTZ NOT NULL,
        qty             SMALLINT NOT NULL CHECK (qty > 0),
        unit_price      NUMERIC(12,2) NOT NULL,
        amount          NUMERIC(12,2) NOT NULL,
        qr_payload      TEXT NOT NULL,
        expires_at      TIMESTAMPTZ NOT NULL,
        status          VARCHAR(10) NOT NULL DEFAULT 'held' CHECK (status IN ('held', 'paid', 'rejected')),
        slip_trans_ref  VARCHAR(100),
        slip_amount     NUMERIC(12,2),
        paid_at         TIMESTAMPTZ,
        phone_purge_at  TIMESTAMPTZ NOT NULL,
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        created_by      UUID REFERENCES staff_user(id),
        updated_by      UUID REFERENCES staff_user(id)
      )
    `);
    await queryRunner.query(`
      CREATE TABLE ticket (
        id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        event_id       UUID NOT NULL REFERENCES event(id),
        hold_id        UUID NOT NULL REFERENCES ticket_hold(id),
        code_hash      CHAR(64) NOT NULL UNIQUE,
        short_code     CHAR(6) NOT NULL,
        checked_in_at  TIMESTAMPTZ,
        checked_in_by  UUID REFERENCES staff_user(id),
        UNIQUE (event_id, short_code)
      )
    `);
    await queryRunner.query(
      `CREATE TRIGGER trg_ticket_hold_updated_at BEFORE UPDATE ON ticket_hold FOR EACH ROW EXECUTE FUNCTION set_updated_at()`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // ticket points at ticket_hold; the trigger goes with its table.
    await queryRunner.query(`DROP TABLE IF EXISTS ticket`);
    await queryRunner.query(`DROP TABLE IF EXISTS ticket_hold`);
    await queryRunner.query(
      `DELETE FROM policy_permission
       WHERE permission_id IN (SELECT id FROM permission WHERE resource = 'ticket' AND action = 'check_in')`,
    );
    await queryRunner.query(`DELETE FROM permission WHERE resource = 'ticket' AND action = 'check_in'`);
  }

  private async seedPermission(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `INSERT INTO permission (resource, action) VALUES ('ticket', 'check_in')
       ON CONFLICT (resource, action) DO NOTHING`,
    );
    await queryRunner.query(
      `INSERT INTO policy_permission (policy_id, permission_id)
       SELECT grant_row.policy_id, perm.id
       FROM (VALUES
         ('00000000-0000-4000-8000-0000000a0001'::uuid),
         ('00000000-0000-4000-8000-0000000a0002'::uuid),
         ('00000000-0000-4000-8000-0000000a0003'::uuid)
       ) AS grant_row(policy_id)
       JOIN permission perm ON perm.resource = 'ticket' AND perm.action = 'check_in'
       ON CONFLICT (policy_id, permission_id) DO NOTHING`,
    );
  }
}
