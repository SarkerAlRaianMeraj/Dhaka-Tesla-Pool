import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { RideStatus } from '../common/enums/ride-status.enum';
import { User } from '../user/user.entity';
import { Zone } from '../zone/zone.entity';
import { RideStatusHistory } from './ride-status-history.entity';

/**
 * One passenger's request for a ride, and everything the platform needs to price it
 * and later match it (PRD §5.1).
 *
 * Two design points are load-bearing:
 *
 * **Zones are foreign keys, not strings (D22).** The SRS conceptual model shows
 * `pickupZone` and `destinationZone` as strings, but FR-DB1 asks for real
 * relationships and constraints throughout. A string cannot enforce that a zone
 * exists, and two requests could spell the same place differently and then never
 * match each other. The API still accepts codes; the service resolves them.
 *
 * **Both fares are stored, not recomputed.** `distanceKm` and
 * `fareEstimatePoysha` are recorded at request time so the price the passenger was
 * shown cannot drift if the fare rule or a zone coordinate is later corrected.
 * `fareFinalPoysha` is written once at `STARTED`, when occupancy is final and the
 * sharing discount can be applied (PRD §6.2); before that it is `null`. Neither
 * number is ever derived again on a read, so a fare the passenger disputes is
 * answerable from the row itself rather than from today's rule.
 */
@Entity('ride_requests')
@Index('idx_ride_requests_passenger_created', ['passenger', 'createdAt'])
// One open ride per passenger (D40). The `where` is raw SQL against the column,
// not the property: it must read exactly as the migration writes it. Mirroring
// the migration here keeps the model honest if `synchronize` ever runs against a
// throwaway database, where a missing index would silently drop the rule.
@Index('uq_ride_requests_one_open_per_passenger', ['passenger'], {
  unique: true,
  where: `"status" NOT IN ('COMPLETED', 'CANCELLED')`,
})
export class Ride {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /**
   * `CASCADE` on delete: a ride is meaningless without its passenger, and the
   * identity tables own their rows (FR-DB1).
   */
  @ManyToOne(() => User, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({ name: 'passenger_id' })
  passenger: User;

  /**
   * `RESTRICT` rather than `CASCADE`: zones are reference data the whole product
   * matches on, so deleting one that rides point at must fail loudly instead of
   * silently erasing history.
   */
  @ManyToOne(() => Zone, { onDelete: 'RESTRICT', nullable: false })
  @JoinColumn({ name: 'pickup_zone_id' })
  pickupZone: Zone;

  @ManyToOne(() => Zone, { onDelete: 'RESTRICT', nullable: false })
  @JoinColumn({ name: 'destination_zone_id' })
  destinationZone: Zone;

  /** Seats asked for, 1-3 (FR-P2.1). Capacity is validated against the Tesla in Phase 3. */
  @Column({ type: 'smallint', name: 'seats_requested' })
  seatsRequested: number;

  /** Manhattan distance on the zone grid, kept so the shown price stays auditable. */
  @Column({ type: 'numeric', precision: 6, scale: 2, name: 'distance_km' })
  distanceKm: string;

  /**
   * The solo estimate in whole poysha, as shown to the passenger (FR-F2). Never a
   * float and never negative.
   */
  @Column({ type: 'integer', name: 'fare_estimate_poysha' })
  fareEstimatePoysha: number;

  /**
   * The final, discounted fare, written once at `STARTED` when occupancy is final
   * (PRD §6.2 step 2). `null` until then: the estimate above is what the passenger
   * was shown while the trip was still theoretical, and this is what they will be
   * charged once every member of the pool is known.
   */
  @Column({ type: 'integer', name: 'fare_final_poysha', nullable: true })
  fareFinalPoysha: number | null;

  @Column({ type: 'varchar', length: 20, default: RideStatus.REQUESTED })
  status: RideStatus;

  /**
   * The audit trail. Every state change appends a row instead of overwriting, so
   * "when did this ride stop being matchable?" is answerable later (NFR-3).
   */
  @OneToMany(() => RideStatusHistory, (history) => history.ride)
  statusHistory: RideStatusHistory[];

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' })
  updatedAt: Date;
}
