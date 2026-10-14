import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * One passenger may hold at most one open ride request (D40, PRD §5.2 `D`).
 *
 * The service checks this before it writes, so the common case already reads a
 * 409 with a sentence. This index is what makes the rule true rather than merely
 * usual: two requests from two tabs, or a double submit that outran a disabled
 * button, can both pass the service's read and still be separated here. A ride
 * that is `COMPLETED` or `CANCELLED` is done with its passenger, so the predicate
 * excludes exactly those two states — the same definition the service's helper
 * uses, repeated rather than imported for the reason the status CHECK is (see
 * the Phase 2 migration).
 *
 * A partial unique index rather than a constraint: a `UNIQUE` constraint cannot
 * carry a `WHERE`, and this uniqueness is conditional on the ride being open.
 *
 * If run against a database that predates the rule and already holds a passenger
 * with two open rides, this fails rather than guessing which one to keep. That is
 * the intended behaviour — silently cancelling someone's live trip to satisfy an
 * index would be a worse outcome than a failed migration an operator can see.
 */
export class AddSingleOpenRideGuard1700000008000 implements MigrationInterface {
  name = 'AddSingleOpenRideGuard1700000008000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE UNIQUE INDEX "uq_ride_requests_one_open_per_passenger"
        ON "ride_requests" ("passenger_id")
        WHERE "status" NOT IN ('COMPLETED', 'CANCELLED')
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP INDEX IF EXISTS "uq_ride_requests_one_open_per_passenger"
    `);
  }
}
