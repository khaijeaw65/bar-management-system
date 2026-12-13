import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * BRIEF-133 (DR-065 A, P-1): shift.open_tab_count — the live visits counted inside the close transaction.
 * Nullable, no default, no backfill: shifts closed before this column keep NULL (no count shown), and a nullable
 * ADD COLUMN with no default changes only the catalog (P-8). down is the exact reverse.
 */
export class ShiftOpenTabCount1764400000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE shift ADD COLUMN open_tab_count INT`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE shift DROP COLUMN open_tab_count`);
  }
}
