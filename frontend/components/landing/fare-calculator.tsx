"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { formatDistance, formatPoysha, formatSeats } from "@/lib/format";
import {
  LANDING_ZONES,
  SEAT_CHOICES,
  bookingHref,
  estimateLandingFare,
  zoneByCode,
  type SeatChoice,
} from "@/lib/landing-config";
import { usePrefersReducedMotion } from "./ride-context";

type Selection = { from: string; to: string; seats: SeatChoice };

const INITIAL: Selection = { from: "uttara", to: "dhanmondi", seats: 1 };
const TWEEN_MS = 450;

const SwapIcon = () => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M4 8h15l-4-4M20 16H5l4 4" />
  </svg>
);

/**
 * The fare calculator (#fare): pick two zones and a seat count and see the price
 * under the real fare rule, before signing in. "Book this seat" carries the
 * choice to `/login`, which hands it on to the booking form.
 *
 * The big number counts from the old price to the new one. That is the only
 * per-frame state on the page, and it lasts 450ms after a change.
 */
export const FareCalculator = () => {
  const reducedMotion = usePrefersReducedMotion();
  const [selection, setSelection] = useState<Selection>(INITIAL);
  /** The number on screen while it counts; `null` once it has settled. */
  const [shown, setShown] = useState<number | null>(null);
  const tweenRef = useRef(0);

  useEffect(() => () => cancelAnimationFrame(tweenRef.current), []);

  const fare = estimateLandingFare(selection.from, selection.to, selection.seats);
  const fromName = zoneByCode(selection.from)?.name ?? selection.from;
  const toName = zoneByCode(selection.to)?.name ?? selection.to;

  const change = (patch: Partial<Selection>): void => {
    const next = { ...selection, ...patch };
    const before = shown ?? fare.sharedPoysha;
    const target = estimateLandingFare(next.from, next.to, next.seats).sharedPoysha;
    cancelAnimationFrame(tweenRef.current);
    setSelection(next);
    if (reducedMotion || before === target) {
      setShown(null);
      return;
    }
    setShown(before);
    let start = 0;
    const step = (now: number): void => {
      start = start || now;
      const u = Math.min(1, (now - start) / TWEEN_MS);
      const eased = 1 - Math.pow(1 - u, 3);
      if (u < 1) {
        setShown(Math.round(before + (target - before) * eased));
        tweenRef.current = requestAnimationFrame(step);
      } else {
        setShown(null);
      }
    };
    tweenRef.current = requestAnimationFrame(step);
  };

  // Choosing the other side's zone swaps the two, as the reference does.
  const setFrom = (e: ChangeEvent<HTMLSelectElement>): void => {
    const value = e.target.value;
    change(value === selection.to ? { from: value, to: selection.from } : { from: value });
  };
  const setTo = (e: ChangeEvent<HTMLSelectElement>): void => {
    const value = e.target.value;
    change(value === selection.from ? { to: value, from: selection.to } : { to: value });
  };
  const swap = (): void => change({ from: selection.to, to: selection.from });

  const perSeatSolo = fare.soloPoysha / fare.seats;
  const percent = (poysha: number): string => `${(poysha / perSeatSolo) * 100}%`;
  const distanceAfterDiscount = fare.distanceChargePoysha - fare.poolDiscountPoysha;
  const savedPoysha = fare.soloPoysha - fare.sharedPoysha;
  const seatsLabel = fare.seats === 1 ? "your seat" : `your ${fare.seats} seats`;

  return (
    <section id="fare" aria-label="Fare calculator" className="lp-container lp-fare">
      <div data-rise className="lp-fare-panel">
        <div className="lp-fare-form">
          <div className="lp-fare-heading">
            <h2 className="lp-section-h2">Where are you headed?</h2>
            <p className="lp-card-text">Pick a route and see your fare before you sign in.</p>
          </div>

          <div className="lp-fare-route">
            <label htmlFor="lp-from" className="lp-field">
              Pickup
              <select id="lp-from" className="lp-select" value={selection.from} onChange={setFrom}>
                {LANDING_ZONES.map((zone) => (
                  <option key={zone.code} value={zone.code}>
                    {zone.name}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="lp-swap"
              aria-label="Swap pickup and drop-off"
              onClick={swap}
            >
              <SwapIcon />
            </button>
            <label htmlFor="lp-to" className="lp-field">
              Drop-off
              <select id="lp-to" className="lp-select" value={selection.to} onChange={setTo}>
                {LANDING_ZONES.map((zone) => (
                  <option key={zone.code} value={zone.code}>
                    {zone.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="lp-fare-seats">
            <span id="lp-seats-label" className="lp-field-label">
              Seats you&apos;re booking
            </span>
            <div role="group" aria-labelledby="lp-seats-label" className="lp-seat-choices">
              {SEAT_CHOICES.map((seats) => (
                <button
                  key={seats}
                  type="button"
                  aria-pressed={seats === selection.seats}
                  className="lp-seat-choice"
                  onClick={() => change({ seats })}
                >
                  {seats}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="lp-fare-result">
          <div className="lp-fare-meta">
            <span>
              {fromName} to {toName}
            </span>
            <span className="lp-fare-km">{formatDistance(fare.distanceKm)} km on the zone grid</span>
          </div>

          <div className="lp-fare-price">
            <span aria-hidden="true" className="lp-fare-amount">
              ৳{formatPoysha(shown ?? fare.sharedPoysha)}
            </span>
            <span aria-hidden="true">{seatsLabel}, shared</span>
            <span className="lp-sr-only" aria-live="polite">
              {`৳${formatPoysha(fare.sharedPoysha)} for ${formatSeats(fare.seats)} when the car is shared.`}
            </span>
          </div>

          <div aria-hidden="true" className="lp-fare-bar">
            <span className="lp-fare-bar-base" style={{ width: percent(fare.basePoysha) }} />
            <span className="lp-fare-bar-distance" style={{ width: percent(distanceAfterDiscount) }} />
            <span className="lp-fare-bar-discount" style={{ width: percent(fare.poolDiscountPoysha) }} />
          </div>
          <ul className="lp-fare-legend">
            <li>
              <span className="lp-key lp-key-base" aria-hidden="true" />
              Base ৳{formatPoysha(fare.basePoysha)}
            </li>
            <li>
              <span className="lp-key lp-key-distance" aria-hidden="true" />
              Distance ৳{formatPoysha(fare.distanceChargePoysha)}
            </li>
            <li>
              <span className="lp-key lp-key-discount" aria-hidden="true" />
              Shared −৳{formatPoysha(fare.poolDiscountPoysha)}
            </li>
            {fare.seats > 1 ? <li>per seat</li> : null}
          </ul>

          <p className="lp-fare-saving">
            Riding alone it&apos;s ৳{formatPoysha(fare.soloPoysha)}. Sharing the car saves you ৳
            {formatPoysha(savedPoysha)}.
          </p>
          <Link
            className="lp-btn lp-btn-solid lp-btn-block"
            href={bookingHref(selection.from, selection.to, selection.seats)}
          >
            Book this seat
          </Link>
          <p className="lp-fare-note">
            Based on the published fare rule: ৳60 base plus ৳15 per km on the zone grid, with
            20% off the distance when the car is shared. The final fare is set when the ride
            starts.
          </p>
        </div>
      </div>
    </section>
  );
};
