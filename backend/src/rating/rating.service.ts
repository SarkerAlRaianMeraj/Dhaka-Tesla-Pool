import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, QueryFailedError, Repository } from 'typeorm';
import {
  RIDE_STATUS_LABELS,
  RideStatus,
} from '../common/enums/ride-status.enum';
import { PoolMembership } from '../pool/pool-membership.entity';
import { Ride } from '../ride/ride.entity';
import { Rating } from './rating.entity';
import { DriverRatingView, RatingView } from './rating.types';

/**
 * Records one passenger-to-driver rating per completed ride (US-T1, screen P6).
 *
 * ## Why a ride can be rated only once, and by the database
 *
 * "Recorded once" is the acceptance criterion, and a single service-level check
 * is a read followed by a write that two submissions can both pass. The unique
 * index on `ride_id` turns the loser into a constraint violation this service
 * reports as a conflict — the same shape as the one-payment-per-ride rule.
 *
 * ## Why the driver is derived, never supplied
 *
 * A client sends only stars. Which driver was rated is read from the ride's pool
 * membership (`pool.tesla.driver`), so a passenger cannot rate a driver they did
 * not ride with, and the id is frozen on the row at rating time. That is also
 * why `rating.driver_id` is denormalised rather than joined on every profile
 * read.
 */
@Injectable()
export class RatingService {
  private static readonly RIDE_CONSTRAINT = 'uq_ratings_ride';

  constructor(
    @InjectRepository(Rating)
    private readonly ratingRepository: Repository<Rating>,
    @InjectRepository(Ride)
    private readonly rideRepository: Repository<Ride>,
    @InjectRepository(PoolMembership)
    private readonly membershipRepository: Repository<PoolMembership>,
  ) {}

  /**
   * Records the caller's rating of the driver who completed `rideId` (US-T1).
   *
   * Only a completed ride can be rated: the driver has finished the trip, which
   * is what makes the rating a memory of a real journey rather than a prediction.
   * A second submission is a 409, and another passenger's ride is a 404 (NFR-1).
   */
  async rate(
    rideId: string,
    passengerId: string,
    stars: number,
  ): Promise<RatingView> {
    const ride = await this.rideRepository.findOne({
      where: { id: rideId, passenger: { id: passengerId } },
    });

    if (ride === null) {
      throw new NotFoundException(`Ride ${rideId} was not found`);
    }

    if (ride.status !== RideStatus.COMPLETED) {
      throw new ConflictException(
        `This ride is ${RIDE_STATUS_LABELS[ride.status]} and cannot be rated yet`,
      );
    }

    const driverId = await this.driverForRide(rideId);
    if (driverId === null) {
      // Unreachable for a completed ride: it reached `COMPLETED` only inside a
      // pool. Held as an invariant so a future path that completes a ride
      // outside a pool cannot record a rating against nobody.
      throw new ConflictException('This ride has no driver to rate');
    }

    try {
      const rating = await this.ratingRepository.save(
        this.ratingRepository.create({
          stars,
          ride: { id: rideId } as Rating['ride'],
          rater: { id: passengerId } as Rating['rater'],
          driver: { id: driverId } as Rating['driver'],
        }),
      );

      return RatingService.toView(rating);
    } catch (error) {
      throw RatingService.explainConflict(error);
    }
  }

  /** One ride's rating, for embedding in a ride read. */
  async findForRide(rideId: string): Promise<RatingView | null> {
    const rating = await this.ratingRepository.findOne({
      where: { ride: { id: rideId } },
    });

    return rating === null ? null : RatingService.toView(rating);
  }

  /** A ride list's ratings in one query, keyed by ride id (see `PaymentService.findForRides`). */
  async findForRides(rideIds: string[]): Promise<Map<string, RatingView>> {
    if (rideIds.length === 0) {
      return new Map();
    }

    const ratings = await this.ratingRepository.find({
      where: { ride: { id: In(rideIds) } },
      relations: { ride: true },
    });

    return new Map(
      ratings.map((rating) => [rating.ride.id, RatingService.toView(rating)]),
    );
  }

  /**
   * The aggregate shown on the driver's profile (US-T1).
   *
   * Rounded to one decimal for display; the raw values are integers, so the
   * rounding is presentation and nothing depends on it. `null` for a driver with
   * no ratings, because "unrated" is not "zero stars".
   */
  async summaryForDriver(driverId: string): Promise<DriverRatingView> {
    const raw = await this.ratingRepository
      .createQueryBuilder('rating')
      .select('AVG(rating.stars)', 'average')
      .addSelect('COUNT(rating.id)', 'count')
      .where('rating."driver_id" = :driverId', { driverId })
      .getRawOne<{ average: string | null; count: string }>();

    const count = raw === undefined ? 0 : Number(raw.count);
    if (count === 0 || raw?.average === null || raw?.average === undefined) {
      return { averageStars: null, ratingCount: 0 };
    }

    return {
      averageStars: Math.round(Number(raw.average) * 10) / 10,
      ratingCount: count,
    };
  }

  /**
   * The driver id frozen onto the ride's pool membership.
   *
   * Reads through `pool.tesla.driver` rather than trusting a caller, and returns
   * `null` rather than throwing so the caller can state the reason in its own
   * words (a completed ride always has one).
   */
  private async driverForRide(rideId: string): Promise<string | null> {
    const membership = await this.membershipRepository.findOne({
      where: { rideRequest: { id: rideId } },
      relations: { pool: { tesla: { driver: true } } },
    });

    return membership?.pool?.tesla?.driver?.id ?? null;
  }

  private static toView(rating: Rating): RatingView {
    return {
      stars: Number(rating.stars),
      ratedAt: rating.createdAt,
    };
  }

  /**
   * Turns the "rated once" unique violation into a 409 the passenger can read,
   * rethrowing anything unrecognised untouched.
   */
  private static explainConflict(error: unknown): unknown {
    if (error instanceof QueryFailedError) {
      const driverError = (
        error as unknown as {
          driverError?: { code?: string; constraint?: string };
        }
      ).driverError;

      if (
        driverError?.code === '23505' &&
        driverError.constraint === RatingService.RIDE_CONSTRAINT
      ) {
        return new ConflictException('You have already rated this ride');
      }
    }

    return error;
  }
}
