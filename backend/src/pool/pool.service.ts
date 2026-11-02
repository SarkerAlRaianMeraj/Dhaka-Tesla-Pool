import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import {
  DRIVER_CANCELLED_REASON,
  isClaimableRideStatus,
  isDriverCancellableRideStatus,
  RIDE_STATUS_LABELS,
  RideStatus,
} from '../common/enums/ride-status.enum';
import { estimateFare } from '../ride/fare';
import { Ride } from '../ride/ride.entity';
import { RideStatusHistory } from '../ride/ride-status-history.entity';
import { Tesla } from '../tesla/tesla.entity';
import {
  buildCorridorIndex,
  canShare,
  MatchableRequest,
} from '../tesla/matching';
import { ZoneService } from '../zone/zone.service';
import { PoolMembership } from './pool-membership.entity';
import { OPEN_POOL_STATUSES, PoolStatus } from './pool-status.enum';
import { Pool } from './pool.entity';
import {
  DriverTripView,
  MyPoolView,
  PoolManifestView,
  PoolMemberView,
} from './pool.types';

/** The three driver actions that move a whole pool through the trip (US-D5). */
export type LifecycleStep = 'arrive' | 'start' | 'complete';

/**
 * The one place a seat is taken or given back (PRD §6.3, SRS FR-C1/NFR-2).
 *
 * ## Why everything here is one function
 *
 * D13: every read and write of `pools`, `pool_memberships`, and the ride's status
 * goes through this service and through a single transaction manager. Splitting
 * the claim across an "accept" service and a "join" service would give two places
 * that decide capacity, and two places that decide capacity is how two callers
 * both believe they held the last seat.
 *
 * `acceptForDriver` and `joinForPassenger` differ only in how the pool is
 * *resolved* — a driver creates theirs, a passenger finds one — and then share
 * `claim`.
 *
 * ## Lock order
 *
 * D13 fixes it: **the pool row, then the ride request.** Every path obeys it, and
 * pools are always taken in ascending `id` order when more than one is a
 * candidate, so no two transactions can each wait for the other's pool.
 *
 * PRD §5.4 shows the sequence directly: `BEGIN; SELECT pool FOR UPDATE` (the
 * second claimant waits), then the membership and the counter together, then the
 * loser re-reads and is refused.
 *
 * ## What makes overbooking impossible
 *
 * Two independent things, deliberately both present:
 *
 * 1. `assertCapacity` runs *under the pool lock*, so it produces a 409 with
 *    readable copy rather than a constraint error the caller cannot act on.
 * 2. `ck_pools_not_overbooked` refuses the write outright if (1) is ever skipped
 *    by a future code path — which is what PRD §6.3 means by "not merely checked
 *    in application code".
 *
 * Because (1) runs first, (2) is unreachable in correct operation. That is the
 * point: a test asserting a clean 409 proves the application check ran, while the
 * constraint stands ready to catch the version of this file that forgets to.
 *
 * ## Why the pool is opened with `ON CONFLICT` rather than a caught exception
 *
 * A caught unique violation aborts the Postgres transaction it happened in, so
 * "insert, catch `23505`, re-read" would leave nowhere to continue. `ON CONFLICT
 * DO NOTHING ... RETURNING` resolves the race atomically and returns nothing on
 * conflict, so the loser simply reads the winner's row and waits for its lock —
 * which is exactly the wait PRD §5.4 draws.
 */
@Injectable()
export class PoolService {
  /** PRD §5.6 / E1: name the cause and offer retry. Never a spinner or a generic failure. */
  static readonly LAST_SEAT_TAKEN =
    'That Tesla is full — its last seat went to another passenger. Try again.';

  /** PRD §6.1 stated back at the caller when two requests may not share. */
  static readonly CANNOT_SHARE =
    'These requests cannot share a Tesla: the pickup zones must be identical and the destinations must share a corridor';

  /** Joining needs a pool that already exists — PRD §5.3 opens one on accept. */
  static readonly NO_OPEN_POOL =
    'No pool is open on your route yet. Wait for a driver to accept, then try again.';

  /** PRD §5.6 / E2, driver-facing half. The passenger's copy lives on the ride. */
  static readonly CANNOT_GO_OFFLINE =
    'You still have assigned passengers on your Tesla. Complete the trip before going offline.';

  /** A lifecycle step with nobody aboard has nothing to advance. */
  static readonly NO_PASSENGERS =
    'You have no passengers aboard, so there is no trip to advance.';

  /**
   * A membership id that is not a seat on the caller's own open pool (E4).
   *
   * One sentence for two situations — never aboard, or already released — because
   * they mean the same thing to the driver, and neither should be confirmed to
   * exist (NFR-1).
   */
  static readonly MEMBERSHIP_NOT_ABOARD =
    'That passenger is not aboard your trip.';

  /** PRD §5.3: `arrive` is the driver's decision to stop taking passengers. */
  static readonly TRIP_UNDER_WAY =
    'This trip is already under way and is not taking more passengers';

  /**
   * The three driver lifecycle actions, each stated as the statuses it requires
   * and writes (US-D5). `finalize` marks the one step that prices the trip; the
   * discount depends on occupancy, and occupancy is final only once the driver
   * has stopped taking passengers — which `start` is (PRD §6.2 step 2).
   *
   * Declared as data rather than three near-identical methods so the gate each
   * action enforces cannot drift from the history it writes.
   */
  private static readonly LIFECYCLE_STEPS: Record<
    LifecycleStep,
    { from: RideStatus; to: RideStatus; finalize: boolean; close: boolean }
  > = {
    arrive: {
      from: RideStatus.ACCEPTED,
      to: RideStatus.DRIVER_ARRIVED,
      finalize: false,
      close: false,
    },
    start: {
      from: RideStatus.DRIVER_ARRIVED,
      to: RideStatus.STARTED,
      finalize: true,
      close: false,
    },
    complete: {
      from: RideStatus.STARTED,
      to: RideStatus.COMPLETED,
      finalize: false,
      // The one step that closes the pool, which is what frees the Tesla to open
      // a fresh one (D12's partial unique index) and lets its driver go offline.
      close: true,
    },
  };

  constructor(
    @InjectRepository(Pool)
    private readonly poolRepository: Repository<Pool>,
    @InjectRepository(PoolMembership)
    private readonly membershipRepository: Repository<PoolMembership>,
    @InjectRepository(Ride)
    private readonly rideRepository: Repository<Ride>,
    private readonly dataSource: DataSource,
    private readonly zoneService: ZoneService,
  ) {}

  /**
   * Opens or joins the driver's pool and holds a seat for `rideId` (FR-D4,
   * US-D4, PRD §5.3 `E -> G`).
   *
   * 201 semantics belong to the caller; this returns the manifest, because what
   * a driver wants immediately after accepting is "who is aboard now" (D4).
   */
  async acceptForDriver(
    tesla: Tesla,
    rideId: string,
  ): Promise<PoolManifestView> {
    await this.dataSource.transaction((manager) =>
      this.claim(manager, rideId, {
        mode: 'driver-accept',
        teslaId: tesla.id,
        seatCapacity: tesla.capacity,
      }),
    );

    // Re-read outside the transaction so the manifest reflects the commit rather
    // than the transaction manager's own snapshot.
    return this.requireManifest(tesla.id);
  }

  /**
   * Holds a seat for the caller's own ride in an existing open pool (PRD A2,
   * D7: no per-join driver approval).
   *
   * The passenger does not name a pool. There is nothing to choose between that
   * a passenger could see — who is driving is not part of the request — so the
   * server resolves it, which also means a passenger cannot join a pool they
   * happen to know the id of but do not fit.
   */
  async joinForPassenger(rideId: string, passengerId: string): Promise<void> {
    const ride = await this.rideRepository.findOne({
      where: { id: rideId, passenger: { id: passengerId } },
    });

    // Another passenger's ride is a 404, not a 403 (NFR-1): a 403 would confirm
    // the id exists, which is the existence leak `findOneOwned` already avoids.
    if (ride === null) {
      throw new NotFoundException(`Ride ${rideId} was not found`);
    }

    await this.dataSource.transaction((manager) =>
      this.claim(manager, rideId, { mode: 'passenger-join' }),
    );
  }

  /**
   * The driver's manifest, or `null` when they have no open pool (D4, D28).
   *
   * `teslaId` rather than the whole entity: every caller here already resolved
   * the Tesla through `TeslaService`, and taking only what is used keeps this
   * service independent of how that resolution happened.
   */
  async getManifest(teslaId: string): Promise<MyPoolView> {
    const pool = await this.poolRepository.findOne({
      where: { tesla: { id: teslaId }, status: In(OPEN_POOL_STATUSES) },
      order: { createdAt: 'DESC' },
    });

    return { pool: pool === null ? null : await this.buildManifest(pool.id) };
  }

  private async requireManifest(teslaId: string): Promise<PoolManifestView> {
    const { pool } = await this.getManifest(teslaId);
    if (pool === null) {
      // Unreachable: the claim just created or used an open pool. Held as an
      // invariant rather than typed away, because a silently missing manifest
      // would render as an empty car to a driver who just accepted somebody.
      throw new ConflictException('The pool could not be read after claiming');
    }
    return pool;
  }

  /**
   * Does this driver still owe a ride? (PRD §5.6 / E2)
   *
   * Read rather than inferred from availability: the assignment lives on the
   * membership, so a driver who went offline and came back still owes the same
   * trip, and availability never describes work already taken.
   */
  async hasAssignedPassengers(teslaId: string): Promise<boolean> {
    const openPool = await this.poolRepository.findOne({
      where: { tesla: { id: teslaId }, status: In(OPEN_POOL_STATUSES) },
    });

    if (openPool === null) {
      return false;
    }

    const memberships = await this.membershipRepository.count({
      where: { pool: { id: openPool.id } },
    });

    return memberships > 0;
  }

  async requireOpenPoolForTesla(teslaId: string): Promise<Pool> {
    const pool = await this.poolRepository.findOne({
      where: { tesla: { id: teslaId }, status: In(OPEN_POOL_STATUSES) },
      order: { createdAt: 'DESC' },
    });

    if (pool === null) {
      throw new ConflictException(
        'You have no active pool to perform this action',
      );
    }

    return pool;
  }

  /**
   * Moves every seat in the driver's open pool through one lifecycle step
   * (US-D5, PRD §5.3 `G -> H -> I -> J`).
   *
   * One method rather than three, because arrive, start and complete differ only
   * in the status they require, the status they write, and whether the trip is
   * being priced (see `LIFECYCLE_STEPS`). The correctness argument is identical
   * for all three: every member moves together, exactly once, under the pool lock.
   *
   * ## Why the pool lock, when only rides change
   *
   * `STARTED` is the instant a fare stops being an estimate, and it must be the
   * instant occupancy stops moving. Holding the pool row lock is what makes those
   * the same instant: a join or accept that is in flight either committed before
   * this transaction reads the members (and is priced with them) or waits for the
   * lock and finds the pool no longer open (D13's single serial point).
   *
   * ## Why the ride write is a compare-and-set
   *
   * The D25 template, applied per member: a ride that is not in `from` is a 409
   * naming the state it is actually in, rather than a write that silently does
   * nothing. Because the whole pool moves in one transaction, an out-of-order tap
   * is refused for every member at once and no ride ends up a state ahead of its
   * pool. No pessimistic lock is needed on the rides: the pool lock already
   * serialises every writer that could move them, so the conditional update is a
   * consistency check rather than a race arbiter.
   */
  async advancePoolLifecycle(
    teslaId: string,
    step: LifecycleStep,
  ): Promise<PoolManifestView> {
    const { from, to, finalize, close } = PoolService.LIFECYCLE_STEPS[step];
    const pool = await this.requireOpenPoolForTesla(teslaId);

    await this.dataSource.transaction(async (manager) => {
      // Taken first, so occupancy cannot change between reading the members and
      // pricing them. `lockPoolRow` is left unlocked-friendly: it joins nothing.
      await this.lockPoolRow(manager, pool.id);

      const members = await manager.getRepository(PoolMembership).find({
        where: { pool: { id: pool.id } },
        relations: { rideRequest: true },
        order: { createdAt: 'ASC' },
      });

      if (members.length === 0) {
        throw new ConflictException(PoolService.NO_PASSENGERS);
      }

      // PRD §6.2: the discount appears when the Tesla carries two or more
      // *passengers*, so it is the member count, not the seat count. One rider
      // holding all three seats is still a solo trip.
      const pooled = members.length >= 2;

      for (const membership of members) {
        const ride = membership.rideRequest;

        if (ride.status !== from) {
          throw PoolService.explainLifecycleConflict(ride.status, step);
        }

        // Computed before the write so the ride and its membership are priced in
        // one statement each, from the same figure.
        const fare = finalize
          ? estimateFare(Number(ride.distanceKm), pooled, ride.seatsRequested)
          : null;

        const { affected } = await manager.getRepository(Ride).update(
          { id: ride.id, status: from },
          {
            status: to,
            ...(fare === null ? {} : { fareFinalPoysha: fare.totalPoysha }),
          },
        );
        if (affected !== 1) {
          // Unreachable under the pool lock, held as an invariant so a future
          // path that skips the lock cannot silently drop a member.
          const current = await manager
            .getRepository(Ride)
            .findOne({ where: { id: ride.id } });
          throw PoolService.explainLifecycleConflict(
            current?.status ?? ride.status,
            step,
          );
        }

        if (fare !== null) {
          // The pool's copy of the same number, so the pool total the driver sees
          // is the discounted total the moment the trip starts (PRD D4/§6.2).
          await manager
            .getRepository(PoolMembership)
            .update(
              { id: membership.id },
              { passengerFarePoysha: fare.totalPoysha },
            );
        }

        await manager.getRepository(RideStatusHistory).save(
          manager.getRepository(RideStatusHistory).create({
            ride: { id: ride.id } as Ride,
            fromStatus: from,
            toStatus: to,
          }),
        );
      }

      if (close) {
        await manager
          .getRepository(Pool)
          .update({ id: pool.id }, { status: PoolStatus.COMPLETED });
      }
    });

    // Re-read after commit so the manifest reflects what was stored, including
    // the final fares and the pool status.
    return this.buildManifest(pool.id);
  }

  /**
   * Drops one passenger's seat and returns their ride to the pool (PRD §5.2 E4).
   *
   * E4 is written as "cancels / no-shows before arrival", and a no-show is one
   * passenger, not a carload: the driver reaches the pickup, one rider is not
   * there, and the trip should still happen for everyone else. So the unit of
   * release is the seat, and this method is the whole of E4's driver side.
   *
   * ## Why the ride goes to `REQUESTED`, not `CANCELLED`
   *
   * `CANCELLED` is the *passenger's* ending. Using it would say the passenger
   * withdrew, would drop the request out of the matcher, and would be read by the
   * one-open-request rule (D40) as though nothing were open. E4's words are
   * "`REQUESTED`-equivalent visibility for re-matching", so the ride goes back to
   * the state a brand-new request occupies, and the caller re-runs the matcher from
   * there.
   *
   * ## Why the trip survives, and what ends it
   *
   * The riders who remain still share the one pickup zone and the one arrival the
   * pool promises (PRD §6.1), so dropping a seat leaves a smaller but entirely
   * coherent pool. Only when the *last* seat is released is there no trip left, and
   * then the pool closes — the state the trip-wide release produced, reached one
   * passenger at a time.
   *
   * ## Order and locking
   *
   * The pool row is locked first (D13), before the membership is even read, so the
   * ride validated and the seats counted are the ones this transaction holds. The
   * lookup is scoped to that pool, and that scope is also the authorisation: a
   * membership belonging to another driver's pool is simply not found (NFR-1 — the
   * driver learns nothing about it, not even that it exists). The ride is a
   * compare-and-set (D25) whose failure names the state it actually found, and the
   * seat goes back through `releaseSeat` only after that write has succeeded — the
   * same order `RideService.cancel` uses, so there is still exactly one place a seat
   * goes back.
   */
  async cancelMember(
    teslaId: string,
    membershipId: string,
  ): Promise<MyPoolView> {
    const pool = await this.requireOpenPoolForTesla(teslaId);

    await this.dataSource.transaction(async (manager) => {
      await this.lockPoolRow(manager, pool.id);

      // `rideRequest` and `pool` are both loaded: the first is what is validated
      // and transitioned, the second is what `releaseSeat` decrements.
      const membership = await manager.getRepository(PoolMembership).findOne({
        where: { id: membershipId, pool: { id: pool.id } },
        relations: { rideRequest: true, pool: true },
      });

      if (membership === null) {
        // Never aboard, or released by a join or a passenger cancel that
        // committed before this transaction took the lock. Both are "that seat is
        // not yours to hand back", and neither is confirmed to exist.
        throw new NotFoundException(PoolService.MEMBERSHIP_NOT_ABOARD);
      }

      if (!isDriverCancellableRideStatus(membership.rideRequest.status)) {
        throw PoolService.releaseConflict(membership.rideRequest.status);
      }

      await this.releaseMember(manager, membership);

      const remaining = await manager.getRepository(PoolMembership).count({
        where: { pool: { id: pool.id } },
      });

      if (remaining === 0) {
        await manager
          .getRepository(Pool)
          .update({ id: pool.id }, { status: PoolStatus.CANCELLED });
      }
    });

    // Read after commit: with riders left this is the manifest minus that
    // passenger, and with none left it is the explicit empty state (D28).
    return this.getManifest(teslaId);
  }

  /**
   * Hands one seat back and records why (E4).
   *
   * The one place a *driver* gives a seat back, so `occupied_seats`, the ride's
   * status and the history entry cannot be moved apart from one another. The caller
   * must already hold the pool lock (D13) and must already have found the ride
   * inside the driver's window.
   */
  private async releaseMember(
    manager: EntityManager,
    membership: PoolMembership,
  ): Promise<void> {
    const ride = membership.rideRequest;

    const { affected } = await manager
      .getRepository(Ride)
      .update(
        { id: ride.id, status: ride.status },
        { status: RideStatus.REQUESTED },
      );

    if (affected !== 1) {
      // Unreachable under the pool lock, held as an invariant so a future caller
      // that skips the lock cannot silently leave a rider behind.
      const current = await manager
        .getRepository(Ride)
        .findOne({ where: { id: ride.id } });
      throw PoolService.releaseConflict(current?.status ?? ride.status);
    }

    await this.releaseSeat(manager, membership, ride.seatsRequested);

    await manager.getRepository(RideStatusHistory).save(
      manager.getRepository(RideStatusHistory).create({
        ride: { id: ride.id } as Ride,
        fromStatus: ride.status,
        toStatus: RideStatus.REQUESTED,
        reason: DRIVER_CANCELLED_REASON,
      }),
    );
  }

  /**
   * The wording for a seat the driver may no longer hand back (E4).
   *
   * Only `STARTED` is reachable here: a completed trip's pool is already closed,
   * so `requireOpenPoolForTesla` refuses it before the membership is read.
   */
  private static releaseConflict(status: RideStatus): ConflictException {
    return new ConflictException(
      `This trip is ${RIDE_STATUS_LABELS[status]} and nobody can be dropped, because the passengers are already being carried.`,
    );
  }

  /**
   * The single wording for an out-of-order lifecycle action (US-D5).
   *
   * Names the state the trip is actually in, because "you cannot do that" leaves
   * the driver guessing which of three taps they missed.
   */
  private static explainLifecycleConflict(
    status: RideStatus,
    step: LifecycleStep,
  ): ConflictException {
    return new ConflictException(
      `This trip is ${RIDE_STATUS_LABELS[status]} and cannot be marked ${
        PoolService.LIFECYCLE_STEPS[step].to === RideStatus.DRIVER_ARRIVED
          ? 'arrived'
          : step === 'start'
            ? 'started'
            : 'completed'
      }`,
    );
  }

  /**
   * **D13, half one — call this before touching the ride.**
   *
   * Finds the membership this ride already holds and locks its pool, so a
   * cancellation and a claim cannot both be adjusting `occupied_seats` at once.
   * Returns `null` for a ride that holds no seat, which is the common case and
   * needs no lock at all.
   *
   * Split from `releaseSeat` because the ordering has to be visible at the call
   * site: the lock must precede the ride's status write, and the seat must be
   * returned only after that write has succeeded. A single method called at the
   * wrong point in `RideService.cancel` would silently invert both.
   */
  async lockRidePool(
    manager: EntityManager,
    rideId: string,
  ): Promise<PoolMembership | null> {
    const membership = await manager.getRepository(PoolMembership).findOne({
      where: { rideRequest: { id: rideId } },
      relations: { pool: true },
    });

    if (membership === null) {
      return null;
    }

    await this.lockPoolRow(manager, membership.pool.id);
    return membership;
  }

  /**
   * **D13, half two — call this after the ride is `CANCELLED`.**
   *
   * Removes the membership and gives the seat back (PRD §6.4: "the seat returns
   * to the pool and the pool total is recomputed"). The counter moves by the same
   * number of seats the claim added, and only inside a transaction that already
   * holds the pool lock from `lockRidePool`.
   *
   * `ck_pools_occupied_floor` is the backstop here rather than a friendly
   * message: releasing more than was held is not something a user can cause, so
   * it is a bug and should surface as one.
   */
  async releaseSeat(
    manager: EntityManager,
    membership: PoolMembership,
    seats: number,
  ): Promise<void> {
    const pool = await manager.getRepository(Pool).findOne({
      where: { id: membership.pool.id },
    });
    if (pool === null) {
      throw new ConflictException(
        'The pool holding this seat no longer exists',
      );
    }

    await manager.getRepository(PoolMembership).delete({ id: membership.id });

    await manager
      .getRepository(Pool)
      .update(
        { id: pool.id, occupiedSeats: pool.occupiedSeats },
        { occupiedSeats: pool.occupiedSeats - seats },
      );
  }

  // ---------------------------------------------------------------- claims

  /**
   * The single claim path. Both public entry points end here.
   *
   * Order is D13, without exception: resolve and lock the pool, lock the ride,
   * then validate against state that can no longer move.
   */
  private async claim(
    manager: EntityManager,
    rideId: string,
    source:
      | { mode: 'driver-accept'; teslaId: string; seatCapacity: number }
      | { mode: 'passenger-join' },
  ): Promise<void> {
    const pool = await this.resolvePool(manager, source);
    const lockedPool = await this.lockPoolRow(manager, pool.id);

    const ride = await this.lockRideRow(manager, rideId);
    if (ride === null) {
      throw new NotFoundException(`Ride ${rideId} was not found`);
    }
    PoolService.assertClaimable(ride);

    const request = await this.loadRequest(manager, rideId);
    const members = await this.loadMembers(manager, lockedPool.id);
    PoolService.assertBoardingOpen(members);
    PoolService.assertCompatible(request, members, await this.corridorIndex());

    const seats = request.seatsRequested;
    PoolService.assertCapacity(lockedPool, seats);

    await manager.getRepository(PoolMembership).save(
      manager.getRepository(PoolMembership).create({
        pool: { id: lockedPool.id } as PoolMembership['pool'],
        rideRequest: { id: rideId } as PoolMembership['rideRequest'],
        // Frozen as base + distance with no discount, because occupancy is not
        // final until the trip starts (PRD §6.2 step 1). The stored estimate is
        // already exactly that figure and is what the passenger was shown.
        passengerFarePoysha: Number(ride.fareEstimatePoysha),
      }),
    );

    // Compare-and-set on the counter itself, so the write verifies what it read
    // under the lock rather than trusting it (D25). Under the lock this cannot
    // lose — if it ever does, the caller hears "full" rather than a 500.
    const { affected } = await manager
      .getRepository(Pool)
      .update(
        { id: lockedPool.id, occupiedSeats: lockedPool.occupiedSeats },
        { occupiedSeats: lockedPool.occupiedSeats + seats },
      );
    if (affected !== 1) {
      throw new ConflictException(PoolService.LAST_SEAT_TAKEN);
    }

    const { affected: rideUpdated } = await manager
      .getRepository(Ride)
      .update(
        { id: rideId, status: ride.status },
        { status: RideStatus.ACCEPTED },
      );
    if (rideUpdated !== 1) {
      // The row moved between the lock and this write, which the lock exists to
      // make impossible. Re-read rather than report a stale reason.
      const current = await manager
        .getRepository(Ride)
        .findOne({ where: { id: rideId } });
      throw PoolService.explainUnclaimable(current?.status ?? ride.status);
    }

    await manager.getRepository(RideStatusHistory).save(
      manager.getRepository(RideStatusHistory).create({
        ride: { id: rideId } as Ride,
        fromStatus: ride.status,
        toStatus: RideStatus.ACCEPTED,
      }),
    );
  }

  /**
   * Finds or opens the pool this claim belongs to, **before** it is locked.
   *
   * A driver's first accept opens one; every later accept and every passenger
   * join finds it. The passenger path only ever finds: PRD §5.3 opens a pool on
   * accept, so there is nothing for a joining passenger to create.
   */
  private async resolvePool(
    manager: EntityManager,
    source:
      | { mode: 'driver-accept'; teslaId: string; seatCapacity: number }
      | { mode: 'passenger-join' },
  ): Promise<Pool> {
    if (source.mode === 'passenger-join') {
      const candidates = await manager.getRepository(Pool).find({
        where: { status: In(OPEN_POOL_STATUSES) },
        // Ascending id everywhere a transaction has a choice of pools, so two
        // claims can never each lock the pool the other holds (D13).
        order: { id: 'ASC' },
      });

      if (candidates.length === 0) {
        throw new ConflictException(PoolService.NO_OPEN_POOL);
      }

      return candidates[0];
    }

    // One path rather than "look, then insert, then catch": a caught unique
    // violation would abort the transaction. `ON CONFLICT` resolves the race
    // against `uq_pools_active_tesla` atomically and answers with nothing when
    // somebody else's pool won, which is when we read theirs.
    const created = await manager.query<{ id: string }[]>(
      `INSERT INTO "pools" ("tesla_id", "seat_capacity")
       VALUES ($1, $2)
       ON CONFLICT ("tesla_id") WHERE "status" IN ('FORMING', 'ACTIVE')
       DO NOTHING
       RETURNING "id"`,
      [source.teslaId, source.seatCapacity],
    );

    if (created.length > 0) {
      return manager.getRepository(Pool).findOneByOrFail({ id: created[0].id });
    }

    const existing = await manager.getRepository(Pool).findOne({
      where: { tesla: { id: source.teslaId }, status: In(OPEN_POOL_STATUSES) },
    });
    if (existing === null) {
      throw new ConflictException('Could not open a pool on your Tesla');
    }
    return existing;
  }

  /**
   * `SELECT ... FOR UPDATE` on the pool row.
   *
   * **No relations joined, deliberately.** TypeORM would emit `FOR UPDATE` across
   * an outer join, which Postgres refuses on the nullable side. Whatever needs
   * relating is loaded by a second, unlocked query — reference data or rows this
   * transaction is about to write anyway.
   */
  private async lockPoolRow(
    manager: EntityManager,
    poolId: string,
  ): Promise<Pool> {
    const pool = await manager.getRepository(Pool).findOne({
      where: { id: poolId },
      lock: { mode: 'pessimistic_write' },
    });

    if (pool === null) {
      // The pool disappeared between resolving it and locking it, which needs
      // both a concurrent delete and this transaction to have begun — and no
      // endpoint deletes a pool.
      throw new ConflictException('That pool no longer exists');
    }

    return pool;
  }

  /** `SELECT ... FOR UPDATE` on the ride, for the same reason as `lockPoolRow`. */
  private async lockRideRow(
    manager: EntityManager,
    rideId: string,
  ): Promise<Ride> {
    const ride = await manager.getRepository(Ride).findOne({
      where: { id: rideId },
      lock: { mode: 'pessimistic_write' },
    });

    if (ride === null) {
      throw new NotFoundException(`Ride ${rideId} was not found`);
    }

    return ride;
  }

  private static assertClaimable(ride: Ride): void {
    if (!isClaimableRideStatus(ride.status)) {
      throw PoolService.explainUnclaimable(ride.status);
    }
  }

  private static explainUnclaimable(status: RideStatus): ConflictException {
    if (status === RideStatus.CANCELLED) {
      return new ConflictException(
        'This ride was cancelled and cannot claim a seat',
      );
    }
    if (status === RideStatus.COMPLETED) {
      return new ConflictException(
        'This ride is already complete and cannot claim a seat',
      );
    }
    // ACCEPTED, DRIVER_ARRIVED or STARTED: somebody holds this seat already.
    return new ConflictException('This ride already holds a seat');
  }

  /**
   * PRD §5.3: `arrive` is where boarding stops.
   *
   * `advancePoolLifecycle` moves every member together and requires them all to be
   * in the step's `from` state, so a member added after the trip has already moved
   * would sit a step behind the rest and wedge the next tap for everyone. Refusing
   * the claim here is what keeps "every member of an open pool shares one state"
   * true — the invariant `PoolManifestView.tripStatus` reports.
   *
   * The common case, a pool with nobody aboard, has no trip and boards freely.
   */
  private static assertBoardingOpen(members: PoolMembership[]): void {
    if (members.some((m) => m.rideRequest.status !== RideStatus.ACCEPTED)) {
      throw new ConflictException(PoolService.TRIP_UNDER_WAY);
    }
  }

  /**
   * PRD §6.1, applied against every member already aboard.
   *
   * Every member, not merely the first incompatible one a convenient query might
   * surface: the rule is pairwise over the whole pool, and a pool where any pair
   * is incompatible is one that should never have formed.
   */
  private static assertCompatible(
    request: MatchableRequest,
    members: PoolMembership[],
    index: ReturnType<typeof buildCorridorIndex>,
  ): void {
    for (const member of members) {
      const other: MatchableRequest = {
        pickupZoneCode: member.rideRequest.pickupZone.code,
        destinationZoneCode: member.rideRequest.destinationZone.code,
      };

      if (!canShare(request, other, index)) {
        throw new ConflictException(PoolService.CANNOT_SHARE);
      }
    }
  }

  /**
   * The capacity decision, under the lock (PRD §6.3, SRS FR-R2).
   *
   * Seats asked for rather than "one", because a request may legitimately hold
   * two or three seats and a pool with one seat free must refuse it. The message
   * is E1 whatever the arithmetic, since the caller cannot tell a race from a
   * stale feed and PRD §5.6 wants the same copy for both.
   */
  private static assertCapacity(pool: Pool, seats: number): void {
    if (pool.occupiedSeats + seats > pool.seatCapacity) {
      throw new ConflictException(PoolService.LAST_SEAT_TAKEN);
    }
  }

  // ------------------------------------------------------------------ reads

  /**
   * What a feed must compare a request against: the seats this Tesla still has
   * open and the routes its open pool is already anchored to.
   *
   * `null` when no pool is open — the driver has nothing aboard, so there is
   * nothing to be compatible with and nothing to filter (D27). The consumer is
   * `TeslaService.listMatchableRides`; the same anchor data, read per claim, is
   * what `assertCompatible` reasons over.
   */
  async poolForFeed(
    teslaId: string,
  ): Promise<{ openSeats: number; anchors: MatchableRequest[] } | null> {
    const pool = await this.poolRepository.findOne({
      where: { tesla: { id: teslaId }, status: In(OPEN_POOL_STATUSES) },
      relations: {
        memberships: {
          rideRequest: { pickupZone: true, destinationZone: true },
        },
      },
    });

    if (pool === null) {
      return null;
    }

    // PRD §5.3: `arrive` stops boarding, so a pool whose trip has moved on fits no
    // one. Reporting zero open seats lets the feed's own filter drop every request,
    // rather than surfacing an accept the claim would refuse (assertBoardingOpen).
    const boardingOpen = pool.memberships.every(
      (membership) => membership.rideRequest.status === RideStatus.ACCEPTED,
    );

    return {
      openSeats: boardingOpen
        ? Math.max(0, pool.seatCapacity - pool.occupiedSeats)
        : 0,
      anchors: pool.memberships.map((membership) => ({
        pickupZoneCode: membership.rideRequest.pickupZone.code,
        destinationZoneCode: membership.rideRequest.destinationZone.code,
      })),
    };
  }

  private async corridorIndex(): Promise<
    ReturnType<typeof buildCorridorIndex>
  > {
    // Built per claim rather than cached: the feed is the hot path, and this
    // runs once per claim, not once per pair. `ZoneService` caches its rows, so
    // the cost is inverting eight zones, not in a query.
    return buildCorridorIndex(await this.zoneService.list());
  }

  /** Zones for one ride, after it has been locked, as a bare matching request. */
  private async loadRequest(
    manager: EntityManager,
    rideId: string,
  ): Promise<MatchableRequest & { seatsRequested: number }> {
    const ride = await manager.getRepository(Ride).findOne({
      where: { id: rideId },
      relations: { pickupZone: true, destinationZone: true },
    });

    if (ride === null) {
      throw new NotFoundException(`Ride ${rideId} was not found`);
    }

    return {
      pickupZoneCode: ride.pickupZone.code,
      destinationZoneCode: ride.destinationZone.code,
      seatsRequested: ride.seatsRequested,
    };
  }

  /** Who is aboard, in join order, with what they need to be shown. */
  private async loadMembers(
    manager: EntityManager,
    poolId: string,
  ): Promise<PoolMembership[]> {
    return manager.getRepository(PoolMembership).find({
      where: { pool: { id: poolId } },
      relations: {
        rideRequest: { pickupZone: true, destinationZone: true },
      },
      order: { createdAt: 'ASC' },
    });
  }

  /** Assembles PRD D4. No per-passenger fare, per §6.5. */
  private async buildManifest(poolId: string): Promise<PoolManifestView> {
    const pool = await this.poolRepository.findOne({
      where: { id: poolId },
      relations: { tesla: true },
    });

    if (pool === null) {
      throw new NotFoundException('That pool no longer exists');
    }

    const rows = await this.membershipRepository.find({
      where: { pool: { id: poolId } },
      relations: {
        rideRequest: {
          passenger: true,
          pickupZone: true,
          destinationZone: true,
        },
      },
      order: { createdAt: 'ASC' },
    });

    const members: PoolMemberView[] = rows.map((row) => ({
      membershipId: row.id,
      rideId: row.rideRequest.id,
      passengerName: row.rideRequest.passenger.name,
      seats: row.rideRequest.seatsRequested,
      pickupZoneName: row.rideRequest.pickupZone.name,
      destinationZoneName: row.rideRequest.destinationZone.name,
      joinedAt: row.createdAt,
    }));

    return {
      poolId: pool.id,
      plate: pool.tesla.plate,
      model: pool.tesla.model,
      status: pool.status,
      seatCapacity: pool.seatCapacity,
      occupiedSeats: pool.occupiedSeats,
      openSeats: Math.max(0, pool.seatCapacity - pool.occupiedSeats),
      members,
      // The only money on this view (PRD §6.5): the sum of frozen fares, which
      // is what §5.5 D4 calls the pool total.
      poolTotalPoysha: rows.reduce(
        (total, row) => total + row.passengerFarePoysha,
        0,
      ),
      // US-D5: the trip state the driver's three taps advance. Every member shares
      // it (`advancePoolLifecycle` moves them in one transaction and `claim` refuses
      // to board once it has moved), so the first seat speaks for the pool. `null`
      // when the pool is empty, which is the D4 "everyone cancelled" state.
      tripStatus: rows.length === 0 ? null : rows[0].rideRequest.status,
    };
  }

  /**
   * Every trip this Tesla has finished, newest first (US-D6, PRD screen D6).
   *
   * "Finished" is `pools.status = COMPLETED` — the state `advancePoolLifecycle`
   * writes at the `complete` step and nothing else produces. That is a stronger
   * definition than "has a final fare": a fare is frozen at `STARTED`, so the fare
   * being present is also true of a trip that is still under way.
   *
   * The completion time is read from each member's `ride_status_history`, not from
   * the pool's `updated_at`, because the history is the append-only record of the
   * transition (NFR-4) and cannot be moved by a later write. Every member completes
   * at the same instant — one lifecycle step moves the whole pool — so the first
   * member's COMPLETED entry speaks for the trip; `updatedAt` is the fallback for a
   * pool whose history is somehow absent rather than a silent `null`.
   */
  async listCompletedTrips(teslaId: string): Promise<DriverTripView[]> {
    const pools = await this.poolRepository.find({
      where: { tesla: { id: teslaId }, status: PoolStatus.COMPLETED },
      relations: {
        tesla: true,
        memberships: {
          rideRequest: { passenger: true, statusHistory: true },
        },
      },
    });

    const trips = pools.map((pool) => {
      const completedAt =
        pool.memberships
          .flatMap((membership) => membership.rideRequest.statusHistory)
          .find((entry) => entry.toStatus === RideStatus.COMPLETED)
          ?.changedAt ?? pool.updatedAt;

      return {
        poolId: pool.id,
        completedAt,
        plate: pool.tesla.plate,
        model: pool.tesla.model,
        seatsUsed: pool.occupiedSeats,
        seatCapacity: pool.seatCapacity,
        passengers: pool.memberships.map(
          (membership) => membership.rideRequest.passenger.name,
        ),
        totalPoysha: pool.memberships.reduce(
          (total, membership) => total + membership.passengerFarePoysha,
          0,
        ),
      };
    });

    return trips.sort(
      (a, b) => b.completedAt.getTime() - a.completedAt.getTime(),
    );
  }
}
