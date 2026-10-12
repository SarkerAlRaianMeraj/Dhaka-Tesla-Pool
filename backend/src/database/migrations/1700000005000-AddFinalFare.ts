import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Phase 5 schema: the final, discounted fare, snapshotted on the ride at `STARTED`.
 *
 * ## Why the ride gets its own copy while the membership also holds one
 *
 * The fare a passenger is *shown* lives on their ride, which is the only row that
 * ride screens already load. `pool_memberships.passenger_fare_poysha` is the pool's
 * view of the same number (it is what the driver's pool total sums), but a
 * passenger never reads a membership and a ride screen must not depend on a join
 * into a table whose foreign keys are `RESTRICT` precisely so membership rows are
 * not casually deleted.
 *
 * This mirrors the copy D10 already accepts for `pools.seat_capacity`, for the same
 * reason and with the same mitigation: both figures are written by the one
 * transition that finalises a trip, inside one transaction, so they cannot disagree
 * within it. The alternative — recomputing the final fare on every read from
 * `distance_km` — was rejected because it would make the price a passenger is
 * charged a function of the current fare rule rather than a record of the fare that
 * was agreed, which is exactly what US-F1 and US-F3 forbid.
 *
 * ## Why it is nullable
 *
 * `NULL` means "not finalised yet", which is true for the whole life of the ride
 * before `STARTED`. A `NOT NULL DEFAULT 0` column could not tell "zero fare" from
 * "not yet priced", and 0 poysha is a fare the fare rule can never produce (the base
 * alone is 30000), so the ambiguity would be real rather than theoretical.
 */
export class AddFinalFare1700000005000 implements MigrationInterface {
  name = 'AddFinalFare1700000005000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "ride_requests"
        ADD COLUMN "fare_final_poysha" integer
    `);

    // Same condition as the estimate: money is whole poysha and never negative.
    await queryRunner.query(`
      ALTER TABLE "ride_requests"
        ADD CONSTRAINT "ck_ride_requests_fare_final_non_negative"
        CHECK ("fare_final_poysha" IS NULL OR "fare_final_poysha" >= 0)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "ride_requests"
        DROP CONSTRAINT IF EXISTS "ck_ride_requests_fare_final_non_negative"
    `);
    await queryRunner.query(`
      ALTER TABLE "ride_requests" DROP COLUMN IF EXISTS "fare_final_poysha"
    `);
  }
}
