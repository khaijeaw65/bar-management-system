import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * BRIEF-149 (expenses-pnl F③, P-2): the system category that performer fees of published events are read into.
 * One new row only: the existing ค่านักดนตรี stays a normal category for manual and recurring entries.
 * A system row cannot be renamed or deleted, so its name together with is_system finds exactly this row on down.
 */
export class FinanceEventPerformerCategory1764600000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `INSERT INTO expense_category (name, sort_order, is_active, is_system) VALUES ('ค่านักดนตรี (อีเวนต์)', 8, true, true)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DELETE FROM expense_category WHERE name = 'ค่านักดนตรี (อีเวนต์)' AND is_system = true`);
  }
}
