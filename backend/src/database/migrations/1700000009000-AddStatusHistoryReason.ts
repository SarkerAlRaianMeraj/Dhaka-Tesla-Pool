import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * A reason on a ride's status history (D42, PRD §5.2 E4).
 *
 * E4 asks that "history records the reason" when a driver hands a trip back. The
 * ride returns to `REQUESTED`, which is also where a brand-new request sits, so
 * the *transition* alone cannot tell a passenger why their driver disappeared. A
 * nullable text column carries that half-sentence without changing the shape of
 * the append-only table: existing rows keep `NULL`, and every transition with no
 * reason to give simply leaves it unset.
 *
 * Nullable rather than `NOT NULL DEFAULT ''`, because "no reason recorded" and "a
 * recorded reason that is empty" are different facts, and only one of them should
 * render a line on the timeline.
 */
export class AddStatusHistoryReason1700000009000 implements MigrationInterface {
  name = 'AddStatusHistoryReason1700000009000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "ride_status_history"
        ADD COLUMN "reason" character varying(255)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "ride_status_history" DROP COLUMN IF EXISTS "reason"
    `);
  }
}
