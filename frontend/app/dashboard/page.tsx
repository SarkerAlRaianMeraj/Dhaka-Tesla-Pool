"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/dashboard/AppShell";
import { BookingPanel } from "@/components/dashboard/BookingPanel";
import { LastRideStrip } from "@/components/dashboard/LastRideStrip";
import { MapPanel } from "@/components/dashboard/MapPanel";
import { RideStatusPanel } from "@/components/dashboard/RideStatusPanel";
import { TeslaPayTopUp } from "@/components/dashboard/TeslaPayTopUp";
import { Topbar } from "@/components/dashboard/Topbar";
import { FormError } from "@/components/form-controls";
import { Eyebrow, Panel } from "@/components/ui/panel";
import { Skeleton } from "@/components/ui/skeleton";
import { apiClient, getErrorMessage, isUnauthorized } from "@/lib/apiClient";
import { useAuth } from "@/lib/auth-context";
import { parseBookingIntent } from "@/lib/booking-intent";
import { formatSeats } from "@/lib/format";
import { usePassengerRides } from "@/lib/use-rides";
import { useRideBooking } from "@/lib/use-ride-booking";
import type { MyTesla, SessionUser, Tesla } from "@/lib/types";

/**
 * The driver home: a small hub, not a second dashboard.
 *
 * The passenger screen is a workspace — book a ride, watch it move — while a driver
 * works from the `/tesla` screen and comes back here to see where things stand. So
 * this stays a summary and a set of doors: the Tesla's state, and links to the three
 * screens a driver actually lives in (requests, history, profile). Reimplementing the
 * request feed here would only give a driver two places to look at the same list.
 *
 * The Tesla summary is read from `/tesla/me` — the same endpoint the `/tesla` screen
 * uses — so the two can never disagree about the plate or the online state.
 */
const DriverHome = ({ user }: { user: SessionUser }) => {
  const router = useRouter();
  const [tesla, setTesla] = useState<Tesla | null>(null);
  const [isLoadingTesla, setIsLoadingTesla] = useState(true);
  const [loadError, setLoadError] = useState<string | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;

    const load = async (): Promise<void> => {
      setIsLoadingTesla(true);
      try {
        const response = await apiClient.get<MyTesla>("/tesla/me");
        if (!cancelled) {
          setTesla(response.data?.tesla ?? null);
          setLoadError(undefined);
        }
      } catch (caught) {
        if (cancelled) return;
        if (isUnauthorized(caught)) {
          router.replace("/login");
          return;
        }
        setLoadError(
          getErrorMessage(caught, "Could not load your Tesla registration."),
        );
      } finally {
        if (!cancelled) setIsLoadingTesla(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [router]);

  const firstName = user.name.split(" ")[0];

  const doors = [
    {
      href: "/tesla",
      label: "Requests",
      detail: "See open requests and move the current trip.",
    },
    {
      href: "/trips",
      label: "History",
      detail: "Every trip you have completed.",
    },
    {
      href: "/profile",
      label: "Profile",
      detail: "Your details, your Tesla, and your password.",
    },
  ];

  return (
    <AppShell>
      <header className="flex flex-col gap-1">
        <Eyebrow>Driver</Eyebrow>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-ink">
          Driver home
        </h1>
        <p className="text-sm text-ink/60">
          Hello, {firstName} &middot; signed in as {user.email}
        </p>
      </header>

      <FormError>{loadError}</FormError>

      <Panel as="article" className="animate-rise">
        <div className="flex flex-col gap-3 px-7 py-6">
          <h2 className="font-display text-lg font-semibold text-ink">
            Your Tesla
          </h2>
          {isLoadingTesla ? (
            <Skeleton className="h-12 w-1/2" label="Loading your Tesla" />
          ) : tesla === null ? (
            <>
              <p className="text-sm text-ink/60">
                You have not registered a Tesla yet. Register it before you can
                take requests.
              </p>
              <Link
                href="/tesla"
                className="font-display text-sm font-semibold text-forest underline decoration-mint decoration-2 underline-offset-4 hover:decoration-forest"
              >
                Register your Tesla
              </Link>
            </>
          ) : (
            <>
              <p className="font-display text-xl font-semibold tracking-tight text-ink">
                {tesla.plate}
              </p>
              <p className="text-sm text-ink/60">
                {tesla.model} &middot; {formatSeats(tesla.capacity)} &middot;{" "}
                {tesla.availability === "ONLINE" ? "Online" : "Offline"}
              </p>
              <Link
                href="/tesla"
                className="font-display text-sm font-semibold text-forest underline decoration-mint decoration-2 underline-offset-4 hover:decoration-forest"
              >
                Manage availability and requests
              </Link>
            </>
          )}
        </div>
      </Panel>

      <nav aria-label="Driver screens" className="grid gap-4 sm:grid-cols-3">
        {doors.map((door) => (
          <Link key={door.href} href={door.href} className="group">
            <Panel className="h-full transition group-hover:-translate-y-0.5">
              <div className="flex flex-col gap-1 px-6 py-5">
                <span className="font-display text-base font-semibold text-ink">
                  {door.label}
                </span>
                <span className="text-xs text-ink/55">{door.detail}</span>
              </div>
            </Panel>
          </Link>
        ))}
      </nav>
    </AppShell>
  );
};

/**
 * The passenger home: the "Kinetic Glass Rails" dashboard.
 *
 * Every figure on this screen comes from the API - the eight zones, the fare from
 * `POST /rides/quote`, the TeslaPay balance on the session, the trip status from
 * `GET /rides`. The one simulated element is the map's illustration, which is
 * labelled as such on its own face.
 *
 * The rail lives in `AppShell`, and `Chrome` withholds the navbar and footer on this
 * route instead of the dashboard hiding them from under a global shell.
 */
const PassengerHome = ({ user }: { user: SessionUser }) => {
  const router = useRouter();
  const goToLogin = useCallback(() => router.replace("/login"), [router]);
  // A route chosen on the landing page arrives as `?from=&to=&riders=` via
  // `/login`. Read once: this component only renders in the browser, after the
  // session check, so `window` is always there.
  const [intent] = useState(() =>
    typeof window === "undefined" ? null : parseBookingIntent(window.location.search),
  );

  const booking = useRideBooking(goToLogin, intent);
  const { activeRide, lastRide, error: ridesError } = usePassengerRides(goToLogin);

  const { zones, pickupZoneCode, destinationZoneCode, currentQuote, submit } =
    booking;

  const pickup = zones.find((zone) => zone.code === pickupZoneCode);
  const destination = zones.find((zone) => zone.code === destinationZoneCode);

  /** A created ride is the passenger's next stop: its own detail page. */
  const handleRequest = async (): Promise<void> => {
    const ride = await submit();
    if (ride) router.push(`/rides/${ride.id}`);
  };

  return (
    <AppShell>
      <Topbar user={user} />

      {ridesError ? (
        <p role="alert" className="mb-4 text-sm text-destructive">
          {ridesError}
        </p>
      ) : null}

      <div className="grid grid-cols-[minmax(340px,.78fr)_minmax(540px,1.22fr)] gap-[26px] max-[1050px]:grid-cols-1">
        <div className="flex min-w-0 flex-col gap-5">
          <BookingPanel
            booking={booking}
            onRequest={() => void handleRequest()}
            hasActiveRide={activeRide !== undefined}
          />
          <RideStatusPanel ride={activeRide} />
          <LastRideStrip ride={lastRide} />
          <Panel as="section" className="animate-rise">
            <div className="flex flex-col gap-4 px-6 py-5">
              <div className="flex flex-col gap-1">
                <h2 className="font-display text-lg font-semibold text-ink">
                  Add money
                </h2>
                <p className="text-xs text-ink/55">
                  Top up your simulated TeslaPay balance to pay a fare in the app.
                </p>
              </div>
              <TeslaPayTopUp />
            </div>
          </Panel>
          <p className="px-2 text-xs text-forest/50">
            <Link href="/rides" className="link link-hover">
              All my rides
            </Link>
          </p>
        </div>

        <MapPanel
          pickup={pickup}
          destination={destination}
          quote={currentQuote}
          seatsRequested={booking.seatsRequested}
          hasActiveRide={activeRide !== undefined}
        />
      </div>
    </AppShell>
  );
};

/**
 * The role-aware landing screen after sign-in.
 *
 * A passenger gets the booking dashboard; a driver gets the hub that leads to their
 * requests, history and profile. Both are decided from the session cookie, which is
 * the single source of truth about who is here.
 */
const DashboardPage = () => {
  const router = useRouter();
  const { user, isLoading } = useAuth();

  useEffect(() => {
    if (!isLoading && !user) router.replace("/login");
  }, [isLoading, user, router]);

  if (isLoading) {
    return (
      <p className="p-6 text-sm text-base-content/60">Checking your session...</p>
    );
  }

  if (!user) return null;

  return user.role === "driver" ? (
    <DriverHome user={user} />
  ) : (
    <PassengerHome user={user} />
  );
};

export default DashboardPage;
