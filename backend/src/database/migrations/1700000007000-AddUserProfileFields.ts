import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Driver/passenger profile: an optional mobile number and address on the account.
 *
 * Neither field is in the brief's `users` shape (SRS §4.1) or in the sign-up form.
 * They exist because the product's own driver profile screen (PRD screen D6, US-D6)
 * is where a person sees and edits who they are, and "who they are" is more than a
 * name and an email. They are nullable for two reasons: every account created before
 * this migration has no value, and a person is allowed not to publish a phone number
 * or a home address at all — an empty profile is a complete one.
 *
 * `mobile_number` is stored as text, not a number: a phone number has a leading `+`,
 * possible spaces or dashes, and may legitimately start with `0`. The shape is
 * validated at the edge by the DTO, not by the column's type.
 *
 * The column length (20 / 255) matches the varchar lengths the entity declares, so
 * the database and the API agree on the ceiling rather than one trusting the other.
 */
export class AddUserProfileFields1700000007000 implements MigrationInterface {
  name = 'AddUserProfileFields1700000007000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "users"
        ADD COLUMN "mobile_number" varchar(20),
        ADD COLUMN "address" varchar(255)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "users"
        DROP COLUMN "address",
        DROP COLUMN "mobile_number"
    `);
  }
}
