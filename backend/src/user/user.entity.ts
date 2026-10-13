import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * One identity for both actors. `role` is the only thing that separates a
 * passenger from a driver, and it is copied into the JWT so authorisation never
 * has to hit the database to know who is calling (NFR-1).
 */
@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 120 })
  name: string;

  @Column({ type: 'varchar', length: 180, unique: true })
  email: string;

  @Column({
    type: 'varchar',
    length: 255,
    name: 'password_hash',
    select: false,
  })
  passwordHash: string;

  @Column({ type: 'varchar', length: 20 })
  role: string;

  /**
   * An optional contact number, as the owner typed it.
   *
   * Nullable because a profile is complete without one and because every account
   * created before the column existed has no value. Stored as text rather than a
   * number so a leading `+`, spaces, and dashes survive; the DTO validates the
   * shape at the edge and this column only bounds the length.
   */
  @Column({
    type: 'varchar',
    length: 20,
    name: 'mobile_number',
    nullable: true,
  })
  mobileNumber: string | null;

  /** An optional address, for the same reasons `mobileNumber` is optional. */
  @Column({ type: 'varchar', length: 255, nullable: true })
  address: string | null;

  /** TeslaPay simulated balance, in poysha. Never a float (FR-F2). */
  @Column({ type: 'integer', name: 'tesla_pay_balance_poysha', default: 0 })
  teslaPayBalancePoysha: number;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' })
  updatedAt: Date;
}
