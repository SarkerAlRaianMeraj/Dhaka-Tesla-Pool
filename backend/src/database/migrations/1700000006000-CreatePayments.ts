import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Phase 6 schema: one payment per completed ride (US-F2, FR-F3).
 *
 * ## Why the method is a CHECK-constrained varchar, not a Postgres enum
 *
 * Same reasoning as `ride_requests.status` (1700000002000). The vocabulary is
 * fixed by the PRD today, but a Postgres enum cannot be extended and rolled back
 * inside a transaction on every server version this runs against, while a CHECK
 * can be dropped and recreated and reads the same in a schema dump.
 *
 * ## Why `ride_id` is UNIQUE
 *
 * A ride is paid for exactly once, and the database is the thing that says so.
 * An application-level "has this been paid?" check is a read followed by a write,
 * which two concurrent requests can both pass; the unique index turns the second
 * one into a constraint violation that the service reports as a conflict. This is
 * the same shape as the one-active-pool-per-Tesla index (D12): a rule enforced by
 * the schema rather than by remembering to check.
 *
 * `amount_poysha` is a copy of the ride's final fare at the moment of payment.
 * It is copied rather than joined because the fare a passenger settled must not
 * move if the fare rule or a zone coordinate is later corrected (US-F1), and
 * because a DELETE / fare reprice must never silently rewrite a settled amount.
 */
export class CreatePayments1700000006000 implements MigrationInterface {
  name = 'CreatePayments1700000006000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "payments" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "method" varchar(20) NOT NULL,
        "amount_poysha" integer NOT NULL,
        "ride_id" uuid NOT NULL REFERENCES "ride_requests"("id") ON DELETE RESTRICT,
        "payer_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "uq_payments_ride" UNIQUE ("ride_id"),
        CONSTRAINT "ck_payments_method" CHECK ("method" IN ('CASH', 'TESLAPAY')),
        CONSTRAINT "ck_payments_amount_non_negative" CHECK ("amount_poysha" >= 0)
      )
    `);

    // Driver earnings and admin views read payments by payer; without this the
    // lookup is a sequential scan of every settlement in the system.
    await queryRunner.query(
      `CREATE INDEX "idx_payments_payer" ON "payments" ("payer_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "payments"`);
  }
}
