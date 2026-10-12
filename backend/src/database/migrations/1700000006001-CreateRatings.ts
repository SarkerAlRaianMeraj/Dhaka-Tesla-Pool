import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Phase 6 schema: one driver rating per completed ride (US-T1).
 *
 * ## Why `ride_id` is UNIQUE
 *
 * "Recorded once" is the acceptance criterion for US-T1, and a unique index is
 * the only version of that promise two concurrent submissions cannot both break.
 * A passenger who has already rated gets a constraint violation, which the
 * service reports as a conflict rather than a silently accepted second row.
 *
 * ## Why `driver_id` is denormalised from the ride
 *
 * The driver a ride is rated is `pools.tesla.driver`, two joins away. Copying the
 * id here keeps "the driver's average rating" a single indexed lookup rather than
 * a join through pools and teslas on every profile read, and it freezes *who was
 * rated* at the moment of rating — the same reason `payments.amount_poysha` is
 * copied. `ON DELETE RESTRICT` on both users means a rating cannot be orphaned by
 * deleting an account, which is the point of an audit trail.
 *
 * `stars` is `smallint` with a CHECK for 1..5, so an out-of-range rating is a
 * database error rather than a badge that renders a star count the UI cannot.
 */
export class CreateRatings1700000006001 implements MigrationInterface {
  name = 'CreateRatings1700000006001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "ratings" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "stars" smallint NOT NULL,
        "ride_id" uuid NOT NULL REFERENCES "ride_requests"("id") ON DELETE RESTRICT,
        "rater_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
        "driver_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "uq_ratings_ride" UNIQUE ("ride_id"),
        CONSTRAINT "ck_ratings_stars_range" CHECK ("stars" BETWEEN 1 AND 5)
      )
    `);

    // A driver profile reads their ratings by driver; this makes the average an
    // index scan instead of a scan of every rating ever recorded.
    await queryRunner.query(
      `CREATE INDEX "idx_ratings_driver" ON "ratings" ("driver_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "ratings"`);
  }
}
