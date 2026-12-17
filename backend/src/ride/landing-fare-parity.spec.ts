import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  LANDING_ZONES,
  SEAT_CHOICES,
  estimateLandingFare,
} from '../../../frontend/lib/landing-config';
import { estimateFare, manhattanDistanceKm } from './fare';

/**
 * The landing page prices routes in the browser, because a visitor has no
 * session and `POST /rides/quote` needs one (D45). That makes
 * `frontend/lib/landing-config.ts` a second copy of the fare rule and the zone
 * grid. This suite is what stops the copy drifting: if `fare.ts` or the seeded
 * zones change, it fails until the landing is changed to match.
 */

const MIGRATION = join(
  __dirname,
  '../database/migrations/1700000001000-CreateIdentitySchema.ts',
);

/** The `[code, name, x, y]` tuples the identity migration seeds. */
const seededZones = (): {
  code: string;
  name: string;
  xKm: number;
  yKm: number;
}[] =>
  [
    ...readFileSync(MIGRATION, 'utf8').matchAll(
      /\['([a-z0-9_]+)', '([^']+)', ([\d.]+), ([\d.]+)\]/g,
    ),
  ].map(([, code, name, x, y]) => ({
    code,
    name,
    xKm: Number(x),
    yKm: Number(y),
  }));

describe('landing fare calculator matches the server (D45)', () => {
  it('lists exactly the seeded zones, with the same names and coordinates', () => {
    const seeded = seededZones();

    expect(seeded).toHaveLength(8);
    expect([...LANDING_ZONES]).toEqual(seeded);
  });

  it('offers the seat counts a Tesla can hold', () => {
    expect([...SEAT_CHOICES]).toEqual([1, 2, 3]);
  });

  it('prices every route and seat count exactly as fare.ts does, alone and shared', () => {
    for (const from of LANDING_ZONES) {
      for (const to of LANDING_ZONES) {
        if (from.code === to.code) continue;
        const distanceKm = manhattanDistanceKm(from, to);
        for (const seats of SEAT_CHOICES) {
          const landing = estimateLandingFare(from.code, to.code, seats);

          expect(landing.distanceKm).toBe(distanceKm);
          expect(landing.soloPoysha).toBe(
            estimateFare(distanceKm, false, seats).totalPoysha,
          );
          expect(landing.sharedPoysha).toBe(
            estimateFare(distanceKm, true, seats).totalPoysha,
          );
        }
      }
    }
  });

  it("shows the hero's published figures: Uttara to Dhanmondi, ৳205.50 alone, ৳176.40 shared", () => {
    const fare = estimateLandingFare('uttara', 'dhanmondi', 1);

    expect(fare.soloPoysha).toBe(20_550);
    expect(fare.sharedPoysha).toBe(17_640);
  });
});
