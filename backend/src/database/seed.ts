import 'reflect-metadata';
// Loads backend/.env for the local `npm run seed` path. The container passes the
// same variables through the environment, so both paths read one source of truth
// — exactly as the migration runner does.
import 'dotenv/config';
import { INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { AppModule } from '../app.module';
import { AuthService } from '../auth/auth.service';
import { AuthUserView } from '../auth/auth.types';
import { Role } from '../common/enums/role.enum';
import { buildConfiguration } from '../config/configuration';
import { NodeEnv, validateEnv } from '../config/env.validation';
import { formatTaka } from '../payment/money';
import { PaymentMethod } from '../payment/payment-method.enum';
import { PaymentService } from '../payment/payment.service';
import { RatingService } from '../rating/rating.service';
import { RideService } from '../ride/ride.service';
import { TeslaAvailability } from '../tesla/tesla-availability.enum';
import { TeslaService } from '../tesla/tesla.service';
import { User } from '../user/user.entity';

/**
 * Seeds the reviewable demo scenario (brief §6/§12, US-T2, FR-D6).
 *
 * ## Why this drives the services instead of inserting rows
 *
 * Every other script in this folder writes SQL or asks TypeORM to; the seed is
 * deliberately the exception. A pool is not a table a row can be dropped into —
 * it is a sequence of locked claims and lifecycle steps whose whole point is that
 * occupancy, the frozen fares, the balance debit and the audit trail all move
 * together (D4, D13, D25). Hand-written INSERTs would have to reproduce each of
 * those rules and would eventually disagree with the code that enforces them; a
 * demo whose numbers contradict the fare engine is worse than no demo. So the
 * seed boots the real `AppModule` as an application context and calls the same
 * services the API calls. The documented fares — Nusrat ৳345.60, Rafiq ৳324.00,
 * Shirin ৳363.60 (PRD §6.2) — are therefore *produced* here, never written down.
 *
 * ## The cast is fixed
 *
 * `PROJECT_PLAN.md` §Cast, brief §12: Jashim owns Bullet; Nusrat, Rafiq and
 * Shirin ride. No `user1`/`driver1` placeholders exist anywhere, including here.
 * The emails are deterministic so a second run recognises the first.
 *
 * ## It is safe to run twice, and it refuses production
 *
 * The seed is a no-op unless `SEED_DEMO_SCENARIO=true`, and it refuses to run
 * under `NODE_ENV=production` without `--force`. When the demo driver already
 * exists it exits without changing anything, which is what makes `docker compose
 * up` on a persisted volume a safe re-run. It assumes migrations have already
 * been applied; the Compose graph sequences `migrate` before `seed` for exactly
 * that reason.
 *
 *   npm run seed                 # development, after `npm run migration:run`
 *   node dist/database/seed.js   # the compiled one-shot container command
 */

/**
 * The seed's own output. Deliberately the console rather than Nest's `Logger`:
 * the app context is created with only `error`/`warn` levels so boot chatter stays
 * quiet, which would silence `Logger.log` here too — the same reason `migrate.ts`
 * writes straight to the console.
 */
const logger = {
  log: (message: string): void => console.log(`[seed] ${message}`),
};

/** The shared password for every demo account; published in the README. */
const DEMO_PASSWORD = 'DhakaDemo123';

/** The driver's address doubles as the marker for "the demo data is present". */
const DEMO_DRIVER_EMAIL = 'jashim@pool.test';

/** Simulated TeslaPay top-up per funded passenger, in poysha (Tk 1,000.00). */
const DEMO_WALLET_TOP_UP_POYSHA = 100_000;

/** Bullet's plate is the one from the wireframe (PRD §5.5 D4). */
const BULLET_PLATE = 'DHAKA-TAXI-01';
const BULLET_CAPACITY = 3;

/**
 * The cast, with the optional profile details filled in.
 *
 * Sign-up does not collect a mobile number or an address, so these are set through
 * `AuthService.updateProfile` — the same path the profile screen uses — which keeps a
 * seeded account indistinguishable from one a person completed by hand. The numbers
 * are `+8801…` fiction; nothing calls them.
 */
const CAST = {
  jashim: {
    name: 'Jashim',
    email: DEMO_DRIVER_EMAIL,
    role: Role.Driver,
    mobileNumber: '+8801711000001',
    address: 'House 12, Road 5, Dhanmondi, Dhaka 1205',
  },
  nusrat: {
    name: 'Nusrat',
    email: 'nusrat@pool.test',
    role: Role.Passenger,
    mobileNumber: '+8801711000002',
    address: 'Apartment 4B, Road 11, Banani, Dhaka 1213',
  },
  rafiq: {
    name: 'Rafiq',
    email: 'rafiq@pool.test',
    role: Role.Passenger,
    mobileNumber: '+8801711000003',
    address: 'House 7, Road 27, Gulshan 1, Dhaka 1212',
  },
  shirin: {
    name: 'Shirin',
    email: 'shirin@pool.test',
    role: Role.Passenger,
    mobileNumber: '+8801711000004',
    address: 'House 3, Road 8, Dhanmondi, Dhaka 1205',
  },
} as const;

async function main(): Promise<void> {
  const config = buildConfiguration(validateEnv(process.env));
  const force = process.argv.includes('--force');

  if (!config.seed.demoScenario) {
    // The common case for a real deployment: the flag is off, so this is a cheap
    // no-op that never opens a database connection.
    logger.log('SEED_DEMO_SCENARIO is not "true"; nothing to seed.');
    return;
  }

  if (config.app.env === NodeEnv.Production && !force) {
    throw new Error(
      'Refusing to seed demo accounts in production. Re-run with --force only if this is deliberate.',
    );
  }

  const app = await NestFactory.createApplicationContext(AppModule, {
    // The seed's own lines are the interesting output; Nest's boot chatter is not.
    logger: ['error', 'warn'],
  });

  try {
    const users = app.get(DataSource).getRepository(User);
    if (await users.findOne({ where: { email: DEMO_DRIVER_EMAIL } })) {
      logger.log(
        `Demo data already present (${DEMO_DRIVER_EMAIL}); nothing to do.`,
      );
      return;
    }

    await buildDemoScenario(app);
  } finally {
    // Without this the connection pool keeps the process alive and the one-shot
    // container never exits.
    await app.close();
  }
}

async function buildDemoScenario(app: INestApplicationContext): Promise<void> {
  const auth = app.get(AuthService);
  const tesla = app.get(TeslaService);
  const rides = app.get(RideService);
  const payments = app.get(PaymentService);
  const ratings = app.get(RatingService);

  const jashim = await register(auth, CAST.jashim);
  const nusrat = await register(auth, CAST.nusrat);
  const rafiq = await register(auth, CAST.rafiq);
  const shirin = await register(auth, CAST.shirin);

  // Bullet, three seats, on duty — so the driver's feed and the pool screens are
  // live the moment a reviewer signs in.
  await tesla.register(
    { plate: BULLET_PLATE, capacity: BULLET_CAPACITY },
    jashim.id,
  );
  await tesla.setAvailability(jashim.id, TeslaAvailability.ONLINE);

  // Fund the passengers who will settle a fare, so TeslaPay has a balance to draw
  // down and the wallet screen has a balance to show.
  await payments.topUp(nusrat.id, DEMO_WALLET_TOP_UP_POYSHA);
  await payments.topUp(rafiq.id, DEMO_WALLET_TOP_UP_POYSHA);

  // --- A completed, shared trip, so history and the rating average exist -------
  // Nusrat and Rafiq share Bullet, which is what makes the fare engine apply the
  // 20% pool discount at STARTED. The finals are therefore the figures PRD §6.2
  // works out by hand; the real lifecycle computes them below.
  const nusratRide = await rides.createRequest(
    {
      pickupZoneCode: 'banani',
      destinationZoneCode: 'mohakhali',
      seatsRequested: 1,
    },
    nusrat.id,
  );
  const rafiqRide = await rides.createRequest(
    {
      pickupZoneCode: 'banani',
      destinationZoneCode: 'gulshan_1',
      seatsRequested: 1,
    },
    rafiq.id,
  );

  await tesla.accept(nusratRide.id, jashim.id); // opens the pool with Nusrat aboard
  await rides.joinPool(rafiqRide.id, rafiq.id); // Rafiq takes the second seat
  await tesla.arrive(jashim.id);
  await tesla.start(jashim.id); // occupancy is final: every fare is discounted
  await tesla.complete(jashim.id); // closes the pool

  // One settlement by each method, so both are demonstrable: Nusrat draws down her
  // wallet, Rafiq pays cash.
  await payments.pay(nusratRide.id, nusrat.id, PaymentMethod.TESLAPAY);
  await payments.pay(rafiqRide.id, rafiq.id, PaymentMethod.CASH);

  // Two ratings give Jashim a non-trivial average rather than a single data point.
  await ratings.rate(nusratRide.id, nusrat.id, 5);
  await ratings.rate(rafiqRide.id, rafiq.id, 4);

  // --- An open pool, so no screen is empty on first boot ----------------------
  // Shirin's request is accepted and left FORMING. The driver's manifest and the
  // arrive/start/complete controls are live; Nusrat or Rafiq can join this pool to
  // replay the three-seat story and watch the discount appear at STARTED.
  const shirinRide = await rides.createRequest(
    {
      pickupZoneCode: 'banani',
      destinationZoneCode: 'dhanmondi',
      seatsRequested: 1,
    },
    shirin.id,
  );
  await tesla.accept(shirinRide.id, jashim.id);

  await report(rides, payments, { nusrat, rafiq, shirin });
}

async function register(
  auth: AuthService,
  who: {
    name: string;
    email: string;
    role: Role;
    mobileNumber: string;
    address: string;
  },
): Promise<AuthUserView> {
  const { user } = await auth.registerUser({
    name: who.name,
    email: who.email,
    password: DEMO_PASSWORD,
    role: who.role,
  });

  // Sign-up collects only name/email/password/role, so the optional profile details
  // are applied the same way the profile screen applies them. The returned view is
  // what the rest of the seed carries, so it already includes them.
  const { user: withProfile } = await auth.updateProfile(user.id, {
    mobileNumber: who.mobileNumber,
    address: who.address,
  });
  return withProfile;
}

/**
 * Prints what was created, including each completed fare and wallet balance read
 * back from the database rather than from a constant. A reviewer copying
 * credentials out of the container log should see the same numbers the screens
 * will.
 */
async function report(
  rides: RideService,
  payments: PaymentService,
  cast: { nusrat: AuthUserView; rafiq: AuthUserView; shirin: AuthUserView },
): Promise<void> {
  const completedFare = async (passenger: AuthUserView): Promise<string> => {
    const history = await rides.listMine(passenger.id);
    const completed = history.find((ride) => ride.fareFinalPoysha !== null);
    return completed?.fareFinalPoysha != null
      ? formatTaka(completed.fareFinalPoysha)
      : 'n/a';
  };
  const wallet = async (passenger: AuthUserView): Promise<string> =>
    formatTaka((await payments.balance(passenger.id)).balancePoysha);

  logger.log('Demo scenario ready. Every account uses the shared password.');
  logger.log(`  password   ${DEMO_PASSWORD}`);
  logger.log(
    `  driver     ${CAST.jashim.email}   Bullet ${BULLET_PLATE}, ${BULLET_CAPACITY} seats, online`,
  );
  logger.log(
    `  passenger  ${CAST.nusrat.email}   completed trip ${await completedFare(cast.nusrat)}, wallet ${await wallet(cast.nusrat)}`,
  );
  logger.log(
    `  passenger  ${CAST.rafiq.email}    completed trip ${await completedFare(cast.rafiq)}, wallet ${await wallet(cast.rafiq)}`,
  );
  logger.log(
    `  passenger  ${CAST.shirin.email}   waiting in an open pool (1 of 3 seats)`,
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
