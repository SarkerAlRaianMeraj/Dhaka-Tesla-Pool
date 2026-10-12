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

/**
 * One passenger's rating of one driver after a completed ride (US-T1).
 *
 * **`ride` is unique, which is the acceptance criterion "recorded once".** A
 * passenger who has already rated gets a constraint violation reported as a
 * conflict; no second row can exist even if two submissions race.
 *
 * **`driver` is denormalised from the ride.** The driver is `pools.tesla.driver`,
 * two joins away, so copying the id keeps a driver's average rating a single
 * indexed lookup and freezes *who was rated* at the moment of rating — the same
 * reason `payments.amount_poysha` is copied. Both user foreign keys are
 * `RESTRICT`: a rating is audit data and must not be orphaned by a deletion.
 *
 * `stars` is a `smallint` constrained to 1..5 by the database, so an
 * out-of-range rating fails loudly instead of rendering a badge the UI cannot
 * draw.
 */
@Entity('ratings')
@Unique('uq_ratings_ride', ['ride'])
@Index('idx_ratings_driver', ['driver'])
export class Rating {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'smallint' })
  stars: number;

  @ManyToOne(() => Ride, { onDelete: 'RESTRICT', nullable: false })
  @JoinColumn({ name: 'ride_id' })
  ride: Ride;

  @ManyToOne(() => User, { onDelete: 'RESTRICT', nullable: false })
  @JoinColumn({ name: 'rater_id' })
  rater: User;

  @ManyToOne(() => User, { onDelete: 'RESTRICT', nullable: false })
  @JoinColumn({ name: 'driver_id' })
  driver: User;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt: Date;
}
