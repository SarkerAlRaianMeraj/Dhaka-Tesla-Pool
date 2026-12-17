/**
 * Everything the landing page's numbers come from: the zones, the fare rule and
 * the hero ride. One file, so a fare on `/` can be checked by hand.
 *
 * The landing prices routes in the browser because a visitor has no session, and
 * `POST /rides/quote` and `GET /zones` both need one. That makes this a second
 * copy of the rule, which `useRideBooking` deliberately avoids for real bookings:
 * the dashboard still asks the server. To keep the copy honest it mirrors
 * `backend/src/ride/fare.ts` step for step, in the same order and with the same
 * rounding, and the zones mirror the seeded grid in
 * `backend/src/database/migrations/1700000001000-CreateIdentitySchema.ts`.
 * `backend/src/ride/landing-fare-parity.spec.ts` checks both against the server
 * for every route and seat count, so a change there fails until this file
 * follows (D45).
 */

export type LandingZone = {
  /** The seeded zone code, which the booking form accepts as a query parameter. */
  code: string;
  name: string;
  xKm: number;
  yKm: number;
};

/** The eight seeded zones, in the order the booking form lists them. */
export const LANDING_ZONES: readonly LandingZone[] = [
  { code: "banani", name: "Banani", xKm: 0, yKm: 0 },
  { code: "gulshan_1", name: "Gulshan 1", xKm: 1.5, yKm: 0.5 },
  { code: "mohakhali", name: "Mohakhali", xKm: 3.0, yKm: 0.8 },
  { code: "dhanmondi", name: "Dhanmondi", xKm: 5.0, yKm: 0.3 },
  { code: "farmgate", name: "Farmgate", xKm: 6.5, yKm: 0.2 },
  { code: "bashundhara", name: "Bashundhara", xKm: 7.5, yKm: 1.5 },
  { code: "mirpur", name: "Mirpur", xKm: 7, yKm: 5 },
  { code: "uttara", name: "Uttara", xKm: 4, yKm: 9 },
];

/** A Tesla carries 1-3 passengers' seats, so a booking asks for 1, 2 or 3. */
export const SEAT_CHOICES = [1, 2, 3] as const;
export type SeatChoice = (typeof SEAT_CHOICES)[number];

/** PRD §6.2, in poysha (1 Taka = 100 poysha). */
export const FARE_RULE = {
  basePoysha: 6_000,
  perKmPoysha: 1_500,
  /** 20% off the distance charge is 1/5 of it, taken by integer division (D23). */
  poolDiscountDivisor: 5,
} as const;

export type LandingFare = {
  distanceKm: number;
  basePoysha: number;
  distanceChargePoysha: number;
  /** Per seat, when the car is shared. */
  poolDiscountPoysha: number;
  seats: number;
  /** For all the seats booked, riding alone. */
  soloPoysha: number;
  /** For all the seats booked, once a second passenger shares the car. */
  sharedPoysha: number;
};

export const zoneByCode = (code: string): LandingZone | undefined =>
  LANDING_ZONES.find((zone) => zone.code === code);

/** Same steps as `estimateFare` in `fare.ts`: Manhattan distance, round once, floor the discount. */
export const estimateLandingFare = (
  fromCode: string,
  toCode: string,
  seats: number,
): LandingFare => {
  const from = zoneByCode(fromCode) ?? LANDING_ZONES[0];
  const to = zoneByCode(toCode) ?? LANDING_ZONES[1];
  const distanceKm = Math.abs(from.xKm - to.xKm) + Math.abs(from.yKm - to.yKm);
  const charge = Math.round(FARE_RULE.perKmPoysha * distanceKm);
  const discount = Math.floor(charge / FARE_RULE.poolDiscountDivisor);

  return {
    distanceKm,
    basePoysha: FARE_RULE.basePoysha,
    distanceChargePoysha: charge,
    poolDiscountPoysha: discount,
    seats,
    soloPoysha: (FARE_RULE.basePoysha + charge) * seats,
    sharedPoysha: (FARE_RULE.basePoysha + charge - discount) * seats,
  };
};

/** Where `/login` sends a visitor who chose a route on the landing. */
export const bookingHref = (fromCode: string, toCode: string, seats: number): string =>
  `/login?${new URLSearchParams({ from: fromCode, to: toCode, riders: String(seats) })}`;

/* --- The hero ride ---------------------------------------------------------- */

export type HeroRider = {
  name: string;
  /** The letter on the rider's seat tile. */
  mark: string;
  colour: string;
};

export type HeroStop = {
  zoneCode: string;
  /** The stop's centre in the hero map's 760x560 viewBox. */
  point: readonly [number, number];
  /** Who boards here; `null` for a stop the car only passes through. */
  rider: HeroRider | null;
  status: string;
};

/**
 * Uttara to Dhanmondi along the drawn route. Three riders board, which is a full
 * Tesla; Farmgate is passed without a pickup, and everyone gets out at Dhanmondi.
 */
export const HERO_STOPS: readonly HeroStop[] = [
  {
    zoneCode: "uttara",
    point: [170, 110],
    rider: { name: "Nadia", mark: "N", colour: "#e4572e" },
    status: "Nadia gets in at Uttara",
  },
  {
    zoneCode: "banani",
    point: [290, 160],
    rider: { name: "Rafi", mark: "R", colour: "#2a6fc9" },
    status: "Rafi joins at Banani. The pool discount kicks in.",
  },
  {
    zoneCode: "mohakhali",
    point: [350, 270],
    rider: { name: "Tania", mark: "T", colour: "#b23a8e" },
    status: "Tania joins at Mohakhali. The car is full.",
  },
  { zoneCode: "farmgate", point: [430, 350], rider: null, status: "Through Farmgate" },
  { zoneCode: "dhanmondi", point: [590, 450], rider: null, status: "Everyone arrives in Dhanmondi" },
];

export const HERO_RIDERS: readonly HeroRider[] = HERO_STOPS.flatMap((stop) =>
  stop.rider ? [stop.rider] : [],
);

/** Nadia's own seat, Uttara to Dhanmondi: the fare the hero's card follows. */
export const HERO_FARE = estimateLandingFare("uttara", "dhanmondi", 1);

/** Riders aboard once the car has reached stop `stop` (0-based). */
export const ridersAboard = (stop: number): number =>
  HERO_STOPS.slice(0, stop + 1).filter((s) => s.rider !== null).length;

/** Nadia's fare at a stop: full price alone, discounted from the second rider on. */
export const heroFareAt = (stop: number): number =>
  ridersAboard(stop) >= 2 ? HERO_FARE.sharedPoysha : HERO_FARE.soloPoysha;

/** The reference design's timing, in milliseconds. */
export const HERO_TIMING = {
  /** Waiting at a stop. */
  dwell: 1500,
  /** Driving to the next stop. */
  drive: 2100,
  /** Resting at the destination before the loop restarts. */
  end: 3600,
} as const;

/** The last stop, where the reduced-motion page shows the car. */
export const HERO_LAST_STOP = HERO_STOPS.length - 1;
