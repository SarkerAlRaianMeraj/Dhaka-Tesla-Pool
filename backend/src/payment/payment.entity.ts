import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { Ride } from '../ride/ride.entity';
import { User } from '../user/user.entity';
import { PaymentMethod } from './payment-method.enum';

/**
 * One settled fare for one completed ride (US-F2, FR-F3).
 *
 * **`ride` is unique, which is what makes "paid exactly once" true.** A read-
 * then-write check in application code cannot stop two concurrent submissions
 * from both seeing "unpaid"; the unique index turns the loser into a constraint
 * violation the service reports as a conflict — the same shape as D12's
 * one-active-pool-per-Tesla index.
 *
 * **`amount_poysha` is copied from the ride's final fare, not joined.** The fare
 * a passenger settled must not move if the fare rule or a zone coordinate is
 * later corrected (US-F1), and a settled row is part of the audit trail
 * (US-R5). The copy is written by the one settle transition, inside the same
 * transaction that debits TeslaPay, so the recorded amount and the balance
 * movement cannot disagree.
 *
 * **Neither foreign key cascades.** Deleting a user or a ride must not silently
 * erase what was paid — `RESTRICT` makes that a loud failure, which is the only
 * behaviour consistent with an append-only audit trail.
 */
@Entity('payments')
@Unique('uq_payments_ride', ['ride'])
@Index('idx_payments_payer', ['payer'])
export class Payment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 20 })
  method: PaymentMethod;

  @Column({ type: 'integer', name: 'amount_poysha' })
  amountPoysha: number;

  @ManyToOne(() => Ride, { onDelete: 'RESTRICT', nullable: false })
  @JoinColumn({ name: 'ride_id' })
  ride: Ride;

  @ManyToOne(() => User, { onDelete: 'RESTRICT', nullable: false })
  @JoinColumn({ name: 'payer_id' })
  payer: User;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt: Date;
}
