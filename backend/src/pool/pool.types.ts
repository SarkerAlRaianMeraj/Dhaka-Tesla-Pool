import { RideStatus } from '../common/enums/ride-status.enum';
import { PoolStatus } from './pool-status.enum';

/**
 * The driver's view of who is aboard (PRD D4).
 *
 * Deliberately **not** carrying any per-passenger fare. PRD §6.5 lets the driver
 * see names, seats, and the *pool total* — the wireframe in §5.5 D4 shows exactly
 * those three and no individual price — because a figure one passenger paid is
 * not the driver's to compare against another's. The total is enough to know what
 * the trip is worth, and it is the only money on this view.
 */
export type PoolManifestView = {
  poolId: string;
  plate: string;
  model: string;
  status: PoolStatus;
  seatCapacity: number;
  occupiedSeats: number;
  /** `seatCapacity - occupiedSeats`, computed here so no screen does arithmetic. */
  openSeats: number;
  members: PoolMemberView[];
  /** Sum of every member's frozen fare, which is what PRD D4 calls the pool total. */
  poolTotalPoysha: number;
  /**
   * How far the trip has come, as one state shared by everyone aboard (US-D5).
   *
   * This is *not* `status` above. `status` is the pool's own lifecycle and stays
   * `FORMING` for the whole trip — it only becomes `COMPLETED` at the end — so a
   * driver screen that read it could not tell `arrive` from `start` and a driver
   * had no way to move the trip at all. This field carries the members' ride
   * state instead, which is what the three driver taps advance.
   *
   * A single value rather than a status per member, because the pool moves as one:
   * `advancePoolLifecycle` refuses unless every member is in the same `from` state,
   * and `claim` stops boarding once the trip is under way, so the members can never
   * disagree. `null` when nobody is aboard — an open pool every passenger has
   * cancelled out of, which has no trip to advance.
   */
  tripStatus: RideStatus | null;
};

/** One seat held by one passenger. No fare, by PRD §6.5. */
export type PoolMemberView = {
  membershipId: string;
  rideId: string;
  passengerName: string;
  seats: number;
  pickupZoneName: string;
  destinationZoneName: string;
  joinedAt: Date;
};

/**
 * The manifest, or an explicit `null` when there is no open pool.
 *
 * An envelope rather than a 404, for the reason `MyTeslaView` is one: "you have
 * not accepted anyone yet" is the ordinary state of a driver who just signed in,
 * not a missing resource, and a page treating it as an error would show "could
 * not load" on the screen whose job is to say "no passengers yet" (D4, D28).
 */
export type MyPoolView = {
  pool: PoolManifestView | null;
};

/**
 * One finished trip, as it appears in a driver's history (US-D6, PRD screen D6).
 *
 * `passengers` carries names, not fares: the manifest already shows the driver who
 * is aboard, so a name is not new information, whereas a per-passenger fare is
 * deliberately withheld everywhere the driver can see (PRD §6.5). The single money
 * figure is the `totalPoysha` — the same pool total the manifest shows — so a driver
 * can read what the trip was worth without comparing one passenger's price to
 * another's.
 *
 * `completedAt` is when the trip actually finished, read from the ride status
 * history rather than from the pool row's `updated_at`: the history is the
 * append-only record of the transition (NFR-4) and cannot be moved by a later write
 * to the pool, so the date a driver sees is the date the event happened.
 */
export type DriverTripView = {
  poolId: string;
  completedAt: Date;
  plate: string;
  model: string;
  seatsUsed: number;
  seatCapacity: number;
  passengers: string[];
  /** The pool total — the sum of every member's frozen fare. */
  totalPoysha: number;
};
