import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  DataSource,
  EntityManager,
  In,
  QueryFailedError,
  Repository,
} from 'typeorm';
import {
  RIDE_STATUS_LABELS,
  RideStatus,
} from '../common/enums/ride-status.enum';
import { Ride } from '../ride/ride.entity';
import { User } from '../user/user.entity';
import { formatTaka } from './money';
import { PaymentMethod } from './payment-method.enum';
import { Payment } from './payment.entity';
import { PaymentView, WalletView } from './payment.types';

/**
 * Settles a completed ride by Cash or simulated TeslaPay, and owns the wallet
 * balance that a TeslaPay settlement draws down (US-F2, FR-F3, PRD §6.6).
 *
 * ## Why settling is one transaction
 *
 * A TeslaPay payment moves two rows — the payer's balance and the payment record
 * — and the product's promise is that the passenger was charged exactly once for
 * exactly the fare they were shown. If the debit committed and the payment insert
 * did not, the balance would be quietly wrong with nothing to point at; if the
 * insert committed and the debit did not, the wallet would hand out free rides.
 * Both rows therefore move together or not at all.
 *
 * ## Why the balance is read under a row lock, then written compare-and-set
 *
 * Two TeslaPay payments for two different rides can arrive at once, and a
 * read-then-write would let both see a balance that covers only one of them and
 * both commit — the same race the pool's seat counter is built to lose (D13,
 * D25). `SELECT ... FOR UPDATE` serialises the two wallets, and the conditional
 * `UPDATE ... WHERE balance = <what we read>` means that even if the lock is ever
 * skipped, the second writer updates nothing and is told to retry rather than
 * silently overdrawing.
 *
 * ## Why Cash needs no lock
 *
 * Cash does not touch the balance, so there is nothing to serialise. Its only
 * invariant is "paid once", and that is the unique index on `ride_id` — a
 * constraint the database enforces, not a check this service remembers to run.
 */
@Injectable()
export class PaymentService {
  /** The one unique constraint that means "this ride is already settled". */
  private static readonly RIDE_CONSTRAINT = 'uq_payments_ride';

  constructor(
    @InjectRepository(Payment)
    private readonly paymentRepository: Repository<Payment>,
    @InjectRepository(Ride)
    private readonly rideRepository: Repository<Ride>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly dataSource: DataSource,
  ) {}

  /**
   * Records the settlement of a ride the caller owns (US-F2).
   *
   * The amount is the ride's own frozen final fare, never a client figure. Only
   * a `COMPLETED` ride can be paid, because until the trip ends the fare is still
   * an estimate and settling it would fix a number the product has promised may
   * still change at `STARTED` (US-F3).
   *
   * A TeslaPay attempt with too small a balance is refused before anything is
   * written, and the refusal names the shortfall in Taka (E5). Cash needs no
   * balance and is therefore always the fallback the same screen offers.
   */
  async pay(
    rideId: string,
    passengerId: string,
    method: PaymentMethod,
  ): Promise<PaymentView> {
    const ride = await this.rideRepository.findOne({
      where: { id: rideId, passenger: { id: passengerId } },
    });

    // Another passenger's ride is a 404, not a 403 (NFR-1), matching every other
    // ride read: a 403 would confirm the ride exists.
    if (ride === null) {
      throw new NotFoundException(`Ride ${rideId} was not found`);
    }

    if (ride.status !== RideStatus.COMPLETED) {
      throw new ConflictException(
        `This ride is ${RIDE_STATUS_LABELS[ride.status]} and cannot be paid yet`,
      );
    }

    const amountPoysha = ride.fareFinalPoysha;
    if (amountPoysha === null) {
      // Unreachable: a ride reaches `COMPLETED` only through the lifecycle step
      // that finalises its fare at `STARTED`. Held as an invariant so a future
      // path that completes a ride without pricing it fails loudly here rather
      // than settling an unpriced trip.
      throw new ConflictException('This ride has no final fare to settle');
    }

    if (amountPoysha < 0) {
      throw new BadRequestException('Invalid fare amount');
    }

    let payment: Payment;
    try {
      payment = await this.dataSource.transaction(
        'SERIALIZABLE',
        async (manager) => {
          if (method === PaymentMethod.TESLAPAY) {
            await this.debitTeslaPay(manager, passengerId, amountPoysha);
          }

          return manager.getRepository(Payment).save(
            manager.getRepository(Payment).create({
              method,
              amountPoysha,
              ride: { id: ride.id } as Payment['ride'],
              payer: { id: passengerId } as Payment['payer'],
            }),
          );
        },
      );
    } catch (error) {
      // The double-settle race is caught here rather than returned as a 500. The
      // transaction is already rolled back, so the debit (if any) has not stood.
      throw PaymentService.explainConflict(error);
    }

    return PaymentService.toView(payment);
  }

  /** The caller's wallet balance (screen P5). */
  async balance(passengerId: string): Promise<WalletView> {
    const user = await this.userRepository.findOne({
      where: { id: passengerId },
    });

    if (user === null) {
      throw new NotFoundException(`User ${passengerId} was not found`);
    }

    return { balancePoysha: Number(user.teslaPayBalancePoysha) };
  }

  /**
   * Adds simulated funds to the caller's own wallet (FR-F3).
   *
   * Locked like the debit, because two top-ups at once must both count; an
   * unlocked read-modify-write would let one overwrite the other and quietly lose
   * the passenger's money.
   */
  async topUp(passengerId: string, amountPoysha: number): Promise<WalletView> {
    const balance = await this.dataSource.transaction(async (manager) => {
      const locked = await manager.getRepository(User).findOne({
        where: { id: passengerId },
        lock: { mode: 'pessimistic_write' },
      });

      if (locked === null) {
        throw new NotFoundException(`User ${passengerId} was not found`);
      }

      const current = Number(locked.teslaPayBalancePoysha);
      await manager
        .getRepository(User)
        .update(
          { id: passengerId },
          { teslaPayBalancePoysha: current + amountPoysha },
        );

      return current + amountPoysha;
    });

    return { balancePoysha: balance };
  }

  /** One ride's settlement, for embedding in a ride read. */
  async findForRide(rideId: string): Promise<PaymentView | null> {
    const payment = await this.paymentRepository.findOne({
      where: { ride: { id: rideId } },
    });

    return payment === null ? null : PaymentService.toView(payment);
  }

  /**
   * A ride list's settlements in one query, keyed by ride id.
   *
   * Batched rather than one query per ride so a passenger with a long history
   * costs one round trip instead of N, while `RideService` keeps the single place
   * a row becomes a view.
   */
  async findForRides(rideIds: string[]): Promise<Map<string, PaymentView>> {
    if (rideIds.length === 0) {
      return new Map();
    }

    const payments = await this.paymentRepository.find({
      where: { ride: { id: In(rideIds) } },
      relations: { ride: true },
    });

    return new Map(
      payments.map((payment) => [
        payment.ride.id,
        PaymentService.toView(payment),
      ]),
    );
  }

  /**
   * Debits the caller's TeslaPay balance, or refuses naming the shortfall (E5).
   *
   * The message states the exact gap and the fare it is against, so the passenger
   * can decide between topping up and paying Cash without doing arithmetic the
   * product already did. That choice is the whole point of E5: the rejection must
   * leave Cash as an obvious way forward.
   */
  private async debitTeslaPay(
    manager: EntityManager,
    passengerId: string,
    amountPoysha: number,
  ): Promise<void> {
    if (amountPoysha <= 0) {
      throw new BadRequestException('Invalid payment amount');
    }

    const user = await manager.getRepository(User).findOne({
      where: { id: passengerId },
      lock: { mode: 'pessimistic_write' },
    });

    if (user === null) {
      throw new NotFoundException(`User ${passengerId} was not found`);
    }

    const balance = Number(user.teslaPayBalancePoysha);
    if (balance < amountPoysha) {
      throw new BadRequestException(
        `Your TeslaPay balance is ${formatTaka(
          amountPoysha - balance,
        )} short of the ${formatTaka(
          amountPoysha,
        )} fare. Top up your wallet, or pay by Cash.`,
      );
    }

    const { affected } = await manager
      .getRepository(User)
      .update(
        { id: passengerId, teslaPayBalancePoysha: balance },
        { teslaPayBalancePoysha: balance - amountPoysha },
      );

    if (affected !== 1) {
      // The lock makes this unreachable; if it ever happens, a refund would be
      // worse than making the passenger retry a payment that did not happen.
      throw new ConflictException(
        'Your TeslaPay balance changed while settling. Try again.',
      );
    }

    if (balance - amountPoysha < 0) {
      throw new ConflictException('Insufficient balance');
    }
  }

  private static toView(payment: Payment): PaymentView {
    return {
      method: payment.method,
      amountPoysha: Number(payment.amountPoysha),
      paidAt: payment.createdAt,
    };
  }

  /**
   * Turns the "paid once" unique violation into a 409 the passenger can read.
   *
   * Anything unrecognised is rethrown untouched, so a genuine fault is never
   * dressed up as a conflict.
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
        driverError.constraint === PaymentService.RIDE_CONSTRAINT
      ) {
        return new ConflictException('This ride has already been paid for');
      }
    }

    return error;
  }
}
