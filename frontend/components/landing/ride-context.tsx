"use client";

import {
  createContext,
  useContext,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { HERO_LAST_STOP } from "@/lib/landing-config";

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

const subscribeToReducedMotion = (onChange: () => void): (() => void) => {
  const query = window.matchMedia(REDUCED_MOTION_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};

/**
 * Whether the visitor asked for less motion. `false` on the server, so the first
 * render matches the server's HTML; the real value takes over right after.
 */
export const usePrefersReducedMotion = (): boolean =>
  useSyncExternalStore(
    subscribeToReducedMotion,
    () => window.matchMedia(REDUCED_MOTION_QUERY).matches,
    () => false,
  );

type RideState = {
  /** The stop the hero car has reached, 0-based. */
  stop: number;
  setStop: (stop: number) => void;
  playing: boolean;
  togglePlaying: () => void;
  reducedMotion: boolean;
};

const RideContext = createContext<RideState | null>(null);

/**
 * The hero ride, shared by the hero map and the route cards so "A fair share"
 * and "Every seat counts" move in step with the car.
 *
 * Only the stop lives in React state, and it changes five times a loop. The car's
 * position changes every frame, so the hero map writes it straight to the SVG.
 * With reduced motion the ride is shown finished: the car at the last stop and
 * every seat filled.
 */
export const RideProvider = ({ children }: { children: ReactNode }) => {
  const [stop, setStop] = useState(0);
  const [playing, setPlaying] = useState(true);
  const reducedMotion = usePrefersReducedMotion();

  const value = useMemo<RideState>(
    () => ({
      stop: reducedMotion ? HERO_LAST_STOP : stop,
      setStop,
      playing: reducedMotion ? false : playing,
      togglePlaying: () => setPlaying((current) => !current),
      reducedMotion,
    }),
    [stop, playing, reducedMotion],
  );

  return <RideContext.Provider value={value}>{children}</RideContext.Provider>;
};

export const useRide = (): RideState => {
  const context = useContext(RideContext);
  if (!context) {
    throw new Error("useRide must be used inside <RideProvider>");
  }
  return context;
};
