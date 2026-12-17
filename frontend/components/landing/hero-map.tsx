"use client";

import { useEffect, useRef } from "react";
import { formatPoysha } from "@/lib/format";
import {
  HERO_LAST_STOP,
  HERO_RIDERS,
  HERO_STOPS,
  HERO_TIMING,
  heroFareAt,
  ridersAboard,
  zoneByCode,
} from "@/lib/landing-config";
import { useRide } from "./ride-context";

/** The route the car follows; the white casing underneath uses the same `d`. */
const ROUTE_D =
  "M170 110 C220 108 264 122 290 160 S318 232 350 270 S392 322 430 350 S548 386 590 450";

const SEGMENT = HERO_TIMING.dwell + HERO_TIMING.drive;
const LOOP = HERO_LAST_STOP * SEGMENT + HERO_TIMING.end;
/** A moment into the last stop: where the reduced-motion page shows the car. */
const STILL_TIME = HERO_LAST_STOP * SEGMENT + 10;

const zoneName = (code: string): string => zoneByCode(code)?.name ?? code;

/**
 * The hero's map card: a shared Tesla drives the route, a rider boards at each
 * pickup, a seat fills and Nadia's fare drops once the car is shared.
 *
 * The animation is the reference design's, ported from its class component. The
 * car is positioned by writing its `transform` attribute every frame, never by
 * React state; only the stop index goes through state, via the shared ride
 * context, so the route cards can follow it. The loop stops while the card is
 * off screen or the tab is hidden, and everything is torn down on unmount.
 */
export const HeroMap = () => {
  const { stop, setStop, playing, togglePlaying, reducedMotion } = useRide();
  const cardRef = useRef<HTMLDivElement>(null);
  const pathRef = useRef<SVGPathElement>(null);
  const carRef = useRef<SVGGElement>(null);
  const fareRef = useRef<HTMLDivElement>(null);
  const statusRef = useRef<HTMLSpanElement>(null);
  /** Time into the loop, kept across pauses and re-runs of the effect. */
  const elapsedRef = useRef(0);
  const playingRef = useRef(playing);
  const reportedStopRef = useRef(stop);
  const shownStopRef = useRef(stop);

  useEffect(() => {
    playingRef.current = playing;
  }, [playing]);

  useEffect(() => {
    const card = cardRef.current;
    const path = pathRef.current;
    const car = carRef.current;
    if (!card || !path || !car) return;

    // Where along the path each stop sits, found by sampling: the stops are
    // drawn points, not path vertices the browser can name.
    const length = path.getTotalLength();
    const best = HERO_STOPS.map(() => ({ distance: Infinity, at: 0 }));
    for (let i = 0; i <= 300; i += 1) {
      const at = (length * i) / 300;
      const q = path.getPointAtLength(at);
      HERO_STOPS.forEach(({ point: [x, y] }, k) => {
        const distance = Math.hypot(q.x - x, q.y - y);
        if (distance < best[k].distance) best[k] = { distance, at };
      });
    }
    const stopAt = best.map((b) => b.at);

    const place = (elapsed: number, report: boolean): void => {
      const t = elapsed % LOOP;
      const i = Math.min(HERO_LAST_STOP, Math.floor(t / SEGMENT));
      let s = stopAt[i];
      if (i < HERO_LAST_STOP) {
        const u = Math.max(0, (t - i * SEGMENT - HERO_TIMING.dwell) / HERO_TIMING.drive);
        const eased = u * u * (3 - 2 * u);
        s += (stopAt[i + 1] - s) * eased;
      }
      const a = path.getPointAtLength(Math.max(0, s - 3));
      const b = path.getPointAtLength(Math.min(length, s + 3));
      const c = path.getPointAtLength(s);
      const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
      car.setAttribute("transform", `translate(${c.x} ${c.y}) rotate(${angle})`);
      if (report && i !== reportedStopRef.current) {
        reportedStopRef.current = i;
        setStop(i);
      }
    };

    if (reducedMotion) {
      // The provider already reports the last stop; only the car needs moving.
      place(STILL_TIME, false);
      return;
    }

    place(elapsedRef.current, false);

    let frame = 0;
    let last = 0;
    let onScreen = false;

    const tick = (now: number): void => {
      frame = requestAnimationFrame(tick);
      const delta = Math.min(60, now - (last || now));
      last = now;
      if (playingRef.current) {
        elapsedRef.current += delta;
        place(elapsedRef.current, true);
      }
    };

    const sync = (): void => {
      const shouldRun = onScreen && !document.hidden;
      if (shouldRun && frame === 0) {
        last = 0;
        frame = requestAnimationFrame(tick);
      } else if (!shouldRun && frame !== 0) {
        cancelAnimationFrame(frame);
        frame = 0;
      }
    };

    const observer = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      sync();
    });
    observer.observe(card);
    document.addEventListener("visibilitychange", sync);

    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", sync);
      cancelAnimationFrame(frame);
    };
  }, [reducedMotion, setStop]);

  // The fare pops and the status line rises each time the car reaches a stop.
  useEffect(() => {
    if (shownStopRef.current === stop) return;
    shownStopRef.current = stop;
    if (reducedMotion) return;
    fareRef.current?.animate(
      [{ transform: "scale(1.35)", color: "#1f9a5b" }, { transform: "scale(1)" }],
      { duration: 500, easing: "ease-out" },
    );
    statusRef.current?.animate(
      [{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }],
      { duration: 350 },
    );
  }, [stop, reducedMotion]);

  const aboard = ridersAboard(stop);
  const [s1, s2, s3, s4, s5] = HERO_STOPS.map((s) => zoneName(s.zoneCode));
  const riderOpacity = (k: number): number => (aboard >= k ? 0 : 1);

  return (
    <div ref={cardRef} className="lp-map-card">
      <svg
        className="lp-map-svg"
        viewBox="0 0 760 560"
        preserveAspectRatio="xMidYMid slice"
        role="img"
        aria-label={`Stylised map of Dhaka. A shared Tesla drives from ${s1} to ${s5}, picking up riders at ${s1}, ${s2} and ${s3}.`}
      >
        <defs>
          <pattern
            id="lp-hero-blocks"
            width="92"
            height="76"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(-12)"
          >
            <rect x="6" y="6" width="34" height="26" rx="4" fill="#bddfca" />
            <rect x="48" y="6" width="36" height="40" rx="4" fill="#c5e4d1" />
            <rect x="6" y="40" width="34" height="28" rx="4" fill="#c5e4d1" />
            <rect x="48" y="54" width="36" height="14" rx="4" fill="#b4dac3" />
          </pattern>
        </defs>
        <rect width="760" height="560" fill="#cfe9d9" />
        <rect width="760" height="560" fill="url(#lp-hero-blocks)" />
        <path d="M-20 470 C90 440 150 500 250 496 S380 540 420 590 L-20 590Z" fill="#8fc9e4" />
        <path
          d="M470 110 C500 150 455 190 486 228 S520 270 496 306"
          fill="none"
          stroke="#8fc9e4"
          strokeWidth="26"
          strokeLinecap="round"
        />
        <path d="M180 300 q40 -34 84 -8 t20 66 q-50 26 -92 4 t-12 -62Z" fill="#8ccb9e" />
        <path d="M590 70 q50 -20 84 14 t-10 70 q-56 12 -80 -16 t6 -68Z" fill="#8ccb9e" />
        <g fill="none" stroke="#f4fbf7" strokeWidth="10" strokeLinecap="round">
          <path d="M-20 210 C120 190 240 250 350 270 S620 250 790 190" />
          <path d="M90 -20 C110 130 60 270 150 420 S240 470 430 350" />
          <path d="M290 160 C420 60 560 40 790 30" />
          <path d="M560 -20 C540 120 590 260 590 450 S600 520 610 590" />
          <path d="M430 350 C560 320 660 350 790 330" />
        </g>
        <path d={ROUTE_D} fill="none" stroke="#ffffff" strokeWidth="30" strokeLinecap="round" />
        <path
          ref={pathRef}
          className="lp-dash-16"
          d={ROUTE_D}
          fill="none"
          stroke="#1f9a5b"
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray="12 10"
        />
        <g fill="#ffffff" stroke="#0f3527" strokeWidth="5">
          <circle cx="170" cy="110" r="10" />
          <circle cx="290" cy="160" r="10" />
          <circle cx="350" cy="270" r="10" />
          <circle cx="430" cy="350" r="10" />
        </g>
        <circle
          className="lp-ping-18"
          cx="590"
          cy="450"
          r="12"
          fill="#ffc24a"
          style={{ transformOrigin: "590px 450px" }}
        />
        <circle cx="590" cy="450" r="13" fill="#ffc24a" stroke="#0f3527" strokeWidth="5" />
        <g
          fontFamily="var(--font-outfit), sans-serif"
          fontSize="23"
          fontWeight="600"
          fill="#0f3527"
          stroke="#e6f4ec"
          strokeWidth="6"
          paintOrder="stroke"
          strokeLinejoin="round"
        >
          <text x="168" y="82" textAnchor="middle">
            {s1}
          </text>
          <text x="320" y="152">
            {s2}
          </text>
          <text x="322" y="292" textAnchor="end">
            {s3}
          </text>
          <text x="404" y="382" textAnchor="end">
            {s4}
          </text>
          <text x="566" y="478" textAnchor="end">
            {s5}
          </text>
        </g>
        <g className="lp-rider" stroke="#ffffff" strokeWidth="3" style={{ opacity: riderOpacity(1) }}>
          <path d="M187 156 a15 15 0 0 1 30 0Z" fill="#e4572e" />
          <circle cx="202" cy="134" r="9" fill="#e4572e" />
        </g>
        <g className="lp-rider" stroke="#ffffff" strokeWidth="3" style={{ opacity: riderOpacity(2) }}>
          <path d="M325 196 a15 15 0 0 1 30 0Z" fill="#2a6fc9" />
          <circle cx="340" cy="174" r="9" fill="#2a6fc9" />
        </g>
        <g className="lp-rider" stroke="#ffffff" strokeWidth="3" style={{ opacity: riderOpacity(3) }}>
          <path d="M383 262 a15 15 0 0 1 30 0Z" fill="#b23a8e" />
          <circle cx="398" cy="240" r="9" fill="#b23a8e" />
        </g>
        <g ref={carRef} transform="translate(170 110)">
          <path d="M26 -9 L84 -24 L84 24 L26 9Z" fill="#ffe39a" opacity="0.6" />
          <rect x="-30" y="-16" width="60" height="32" rx="13" fill="#0f3527" stroke="#ffffff" strokeWidth="3" />
          <path d="M6 -11 Q16 0 6 11 L-14 11 Q-19 0 -14 -11Z" fill="#7fc4a3" />
          <path d="M23 -11 h4 v5 h-4Z M23 6 h4 v5 h-4Z" fill="#ffe39a" />
          <path d="M-28 -10 h3 v5 h-3Z M-28 5 h3 v5 h-3Z" fill="#ff6b4a" />
        </g>
      </svg>

      <div className="lp-map-fare lp-bob">
        <div className="lp-map-fare-label">{HERO_RIDERS[0].name}&apos;s seat</div>
        <div ref={fareRef} className="lp-map-fare-value">
          ৳{formatPoysha(heroFareAt(stop))}
        </div>
      </div>

      <div className="lp-map-status">
        <div className="lp-map-seats">
          {HERO_RIDERS.map((rider, i) => {
            const on = i < aboard;
            return (
              <span
                key={rider.mark}
                className="lp-map-seat"
                style={{
                  background: on ? rider.colour : "transparent",
                  border: `1.5px ${on ? `solid ${rider.colour}` : "dashed #7fa994"}`,
                }}
              >
                {on ? rider.mark : ""}
              </span>
            );
          })}
        </div>
        <span ref={statusRef} className="lp-map-status-text">
          {HERO_STOPS[stop].status}
        </span>
      </div>

      {reducedMotion ? null : (
        <button
          type="button"
          className="lp-map-toggle"
          aria-label={playing ? "Pause animation" : "Play animation"}
          onClick={togglePlaying}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="currentColor">
            {playing ? <path d="M3 2h4v12H3Z M9 2h4v12H9Z" /> : <path d="M4 2l10 6l-10 6Z" />}
          </svg>
        </button>
      )}
    </div>
  );
};
