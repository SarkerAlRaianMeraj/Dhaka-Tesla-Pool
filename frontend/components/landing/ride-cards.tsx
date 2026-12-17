"use client";

import { formatPoysha } from "@/lib/format";
import { HERO_FARE, HERO_RIDERS, heroFareAt, ridersAboard } from "@/lib/landing-config";
import { useRide } from "./ride-context";

/** A seat, as drawn in the reference design. */
const SeatIcon = () => (
  <svg
    width="22"
    height="22"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M6 11V7a3 3 0 0 1 3-3h6a3 3 0 0 1 3 3v4M4 11a2 2 0 0 1 2 2v2h12v-2a2 2 0 1 1 4 0v3a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3v-3a2 2 0 0 1 2-2ZM6 19v2M18 19v2" />
  </svg>
);

/**
 * "A fair share." and "Every seat counts.", following the hero ride: Nadia's
 * fare drops once Rafi joins, and the seats fill as the riders board.
 */
export const RideCards = () => {
  const { stop } = useRide();
  const aboard = ridersAboard(stop);
  const fare = heroFareAt(stop);
  const shared = aboard >= 2;

  return (
    <div className="lp-route-side">
      <article data-rise className="lp-card lp-side-card">
        <div className="lp-fair-line">
          <span>
            {shared
              ? `৳${formatPoysha(HERO_FARE.soloPoysha)} − ৳${formatPoysha(HERO_FARE.poolDiscountPoysha)} =`
              : "Riding alone"}
          </span>
          <span className="lp-fair-value">৳{formatPoysha(fare)}</span>
        </div>
        <div aria-hidden="true" className="lp-fair-track">
          <div
            className="lp-fair-bar"
            style={{ width: `${(fare / HERO_FARE.soloPoysha) * 100}%` }}
          />
        </div>
        <h3 className="lp-side-title">A fair share.</h3>
        <p className="lp-card-text">
          Your price is shown before you book. Sharing takes 20% off the distance
          charge, and never adds to it.
        </p>
      </article>
      <article data-rise className="lp-card lp-side-card">
        <div
          role="img"
          aria-label={`Seats in the shared car: ${aboard} of ${HERO_RIDERS.length} filled`}
          className="lp-seat-row"
        >
          {HERO_RIDERS.map((rider, i) => (
            <span key={rider.mark} className={`lp-seat ${i < aboard ? "is-on" : ""}`}>
              <SeatIcon />
            </span>
          ))}
        </div>
        <h3 className="lp-side-title">Every seat counts.</h3>
        <p className="lp-card-text">
          Your seat is held when you book, so the pool is never overbooked.
        </p>
      </article>
    </div>
  );
};
