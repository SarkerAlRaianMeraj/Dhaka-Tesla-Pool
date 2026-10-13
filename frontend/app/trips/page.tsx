"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/dashboard/AppShell";
import { FormError } from "@/components/form-controls";
import { Eyebrow, Panel } from "@/components/ui/panel";
import { Skeleton } from "@/components/ui/skeleton";
import { apiClient, getErrorMessage, isUnauthorized } from "@/lib/apiClient";
import { useAuth } from "@/lib/auth-context";
import { formatPoysha, formatTimestamp } from "@/lib/format";
import type { DriverTrip } from "@/lib/types";

/**
 * A driver's finished trips (US-D6, PRD screen D6).
 *
 * Newest first, ordered by the API from each trip's own completion time rather than
 * from when the row was touched. The list is scoped by the API to the caller's own
 * Tesla, so there is no driver filter to get wrong here.
 *
 * Each row shows the vehicle, who was aboard, when the trip finished, and the single
 * pool total — never a per-passenger fare. A pool carries passengers to different
 * destinations, so there is no one route to show; the people aboard is the honest
 * summary of what the trip was.
 */
const TripsPage = () => {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const [trips, setTrips] = useState<DriverTrip[]>([]);
  const [error, setError] = useState<string | undefined>(undefined);
  const [isLoadingTrips, setIsLoadingTrips] = useState(true);

  useEffect(() => {
    if (isLoading) return;
    if (!user) {
      router.replace("/login");
      return;
    }
    if (user.role !== "driver") {
      router.replace("/dashboard");
      return;
    }

    let cancelled = false;

    const fetchTrips = async (): Promise<void> => {
      setIsLoadingTrips(true);
      try {
        const response = await apiClient.get<DriverTrip[]>("/tesla/trips");
        if (!cancelled) {
          setTrips(response.data);
          setError(undefined);
        }
      } catch (caught) {
        if (cancelled) return;
        if (isUnauthorized(caught)) {
          router.replace("/login");
          return;
        }
        setError(getErrorMessage(caught, "Could not load your trips."));
      } finally {
        if (!cancelled) setIsLoadingTrips(false);
      }
    };

    void fetchTrips();
    return () => {
      cancelled = true;
    };
  }, [isLoading, user, router]);

  if (isLoading) {
    return (
      <AppShell>
        <p className="text-sm text-ink/60">Checking your session...</p>
      </AppShell>
    );
  }

  if (!user || user.role !== "driver") return null;

  return (
    <AppShell>
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-8">
        <header className="flex flex-col gap-1">
          <Eyebrow>Driver</Eyebrow>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-ink">
            Trip history
          </h1>
          <p className="text-sm text-ink/60">
            {trips.length === 0
              ? "Nothing completed yet."
              : `${trips.length} completed ${
                  trips.length === 1 ? "trip" : "trips"
                }, most recent first.`}
          </p>
        </header>

        <FormError>{error}</FormError>

        {isLoadingTrips ? (
          <div className="flex flex-col gap-3">
            {[0, 1].map((k) => (
              <Panel key={k} className="px-6 py-6">
                <Skeleton className="h-5 w-2/5" label="Loading your trips" />
                <Skeleton className="mt-3 h-4 w-3/5" label="Loading your trips" />
              </Panel>
            ))}
          </div>
        ) : trips.length === 0 ? (
          <Panel className="animate-rise px-7 py-10">
            <div className="flex flex-col items-start gap-3">
              <h2 className="font-display text-lg font-semibold text-ink">
                No trips yet
              </h2>
              <p className="text-sm text-ink/60">
                When you accept passengers and complete a trip, it will appear
                here with the people you carried and the pool total.
              </p>
              <Link
                href="/tesla"
                className="mt-2 inline-flex min-h-[44px] items-center justify-center rounded-2xl bg-mint px-5 font-display text-sm font-semibold text-ink shadow-[0_8px_18px_color-mix(in_oklab,var(--color-mint)_24%,transparent)] transition hover:translate-y-[-2px] active:translate-y-0 active:scale-[.98]"
              >
                Go to your requests
              </Link>
            </div>
          </Panel>
        ) : (
          <ul className="flex flex-col gap-3">
            {trips.map((trip) => (
              <li key={trip.poolId}>
                <Panel className="px-6 py-5">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex min-w-0 flex-col gap-1">
                      <p className="font-display font-semibold text-ink">
                        {trip.plate} &middot; {trip.model}
                      </p>
                      <p className="text-xs text-ink/55">
                        {trip.seatsUsed} of {trip.seatCapacity} seats &middot;
                        completed {formatTimestamp(trip.completedAt)}
                      </p>
                      <p className="truncate text-xs text-ink/45">
                        {trip.passengers.join(", ")}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-0.5">
                      <span className="font-display font-semibold tabular-nums text-ink">
                        {formatPoysha(trip.totalPoysha)}
                      </span>
                      <span className="text-[11px] uppercase tracking-wide text-ink/40">
                        Pool total
                      </span>
                    </div>
                  </div>
                </Panel>
              </li>
            ))}
          </ul>
        )}

        <p className="text-xs text-ink/50">
          Back to{" "}
          <Link
            className="font-semibold text-forest underline decoration-mint decoration-2 underline-offset-4 hover:decoration-forest"
            href="/dashboard"
          >
            your dashboard
          </Link>
        </p>
      </div>
    </AppShell>
  );
};

export default TripsPage;
