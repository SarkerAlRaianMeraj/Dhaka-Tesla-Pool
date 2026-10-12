import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Phase 6: the wallet balance can never go negative, enforced by the database.
 *
 * `PaymentService` already refuses a TeslaPay debit that would overdraw, under a
 * row lock and with a compare-and-set — so this constraint is unreachable in
 * correct operation. It exists for the same reason `ck_pools_not_overbooked`
 * does (PRD §6.3): a future code path that writes the balance without going
 * through the service should fail loudly rather than mint a passenger money. One
 * check, on the table, is a stronger promise than a comment on a method.
 *
 * The column itself is created by the Phase 1 identity migration, so this adds a
 * constraint and nothing else — which is also why its `down` drops only the
 * constraint and leaves the column in place.
 */
export class AddTeslaPayBalanceGuard1700000006002 implements MigrationInterface {
  name = 'AddTeslaPayBalanceGuard1700000006002';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "users"
        ADD CONSTRAINT "ck_users_tesla_pay_balance_non_negative"
        CHECK ("tesla_pay_balance_poysha" >= 0)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "users"
        DROP CONSTRAINT "ck_users_tesla_pay_balance_non_negative"
    `);
  }
}
