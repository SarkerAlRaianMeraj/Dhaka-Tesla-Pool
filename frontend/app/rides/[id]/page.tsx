"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { FormError, TextInput } from "@/components/form-controls";
import { Layout } from "@/components/Layout/layout";
import { Modal } from "@/components/ui/modal";
import { Eyebrow, Panel } from "@/components/ui/panel";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusPill } from "@/components/ui/status-pill";
import { apiClient, getErrorMessage, isUnauthorized } from "@/lib/apiClient";
import { useAuth } from "@/lib/auth-context";
import {
  formatDistance,
  formatPoysha,
  formatSeats,
  formatTimestamp,
} from "@/lib/format";
import type { PaymentMethod, Ride, Wallet } from "@/lib/types";

const TOP_UP_PRESETS_TAKA = [250, 500, 1000];

/**
 * The wallet read, shared by the settle screen's load effect and its handlers.
 *
 * It only fetches and returns the balance; it sets no state, so whoever calls it
 * decides how the result lands (into the panel, or straight after a payment).
 */
const fetchWalletBalance = async (): Promise<Wallet> => {
  const response = await apiClient.get<Wallet>("/wallet");
  return response.data;
};

/** The shared mint action styling the page already uses, so Pay and Rate match Join. */
const actionClass =
  "inline-flex min-h-[50px] w-full items-center justify-center rounded-2xl bg-mint px-6 font-display text-sm font-semibold text-ink shadow-[0_10px_24px_color-mix(in_oklab,var(--color-mint)_28%,transparent)] transition hover:translate-y-[-2px] hover:shadow-[0_14px_30px_color-mix(in_oklab,var(--color-mint)_36%,transparent)] active:translate-y-0 active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-55";

/**
 * One ride, with the fare breakdown and its status history (FR-P4.2, FR-P4.3).
 *
 * The history is rendered as a plain list rather than a progress tracker. Phase 5
 * owns the full tracker with plain-language explanations for every state; this
 * shows the trail as recorded so a passenger can see when a ride was requested and,
 * if it was cancelled, when.
 *
 * The Cancel button's visibility comes from `ride.cancellable`, which the API
 * computes. The browser does not re-derive the rule, so the button can never offer
 * something the server will then refuse.
 *
 * A completed ride gets two more panels, in the PRD's K -> L -> M order: settle by
 * Cash or TeslaPay (US-F2, E5, screen P5), then rate the driver once (US-T1,
 * screen P6). Their buttons appear only because `ride.payment` / `ride.rating` are
 * null, so the server's own records decide whether the screen shows a form or a
 * receipt.
 */
const RideDetailPage = () => {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const rideId = params.id;
  const { user, isLoading } = useAuth();

  const [ride, setRide] = useState<Ride | null>(null);
  const [error, setError] = useState<string | undefined>(undefined);
  const [isCancelling, setIsCancelling] = useState(false);
  const [isJoining, setIsJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | undefined>(undefined);

  // Phase 6: settlement (screen P5).
  const [method, setMethod] = useState<PaymentMethod>("TESLAPAY");
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [isPaying, setIsPaying] = useState(false);
  const [paymentError, setPaymentError] = useState<string | undefined>(
    undefined,
  );
  const [dismissedPaymentFor, setDismissedPaymentFor] = useState<string | null>(null);
  const [topUpTaka, setTopUpTaka] = useState(0);
  const [isToppingUp, setIsToppingUp] = useState(false);
  const [topUpError, setTopUpError] = useState<string | undefined>(undefined);

  // Phase 6: the driver rating (screen P6).
  const [stars, setStars] = useState(0);
  const [isRating, setIsRating] = useState(false);
  const [rateError, setRateError] = useState<string | undefined>(undefined);

  /**
   * Which ride id the current `ride` state belongs to.
   *
   * "Loading" is derived from it rather than stored: navigating from one ride to
   * another reuses this component instance, so a stored `isLoading` flag would go
   * stale and briefly show the previous ride under the new URL. Comparing ids keeps
   * the skeleton showing for exactly as long as the fetch is outstanding, with no
   * state written from inside an effect.
   */
  const [settledRideId, setSettledRideId] = useState<string | null>(null);
  const isLoadingRide = settledRideId !== rideId;

  useEffect(() => {
    if (isLoading) return;
    if (!user) {
      router.replace("/login");
      return;
    }

    let cancelled = false;

    const fetchRide = async (): Promise<void> => {
      try {
        const response = await apiClient.get<Ride>(`/rides/${rideId}`);
        if (!cancelled) {
          setRide(response.data);
          setError(undefined);
        }
      } catch (caught) {
        if (cancelled) return;
        if (isUnauthorized(caught)) {
          router.replace("/login");
          return;
        }
        setRide(null);
        setError(getErrorMessage(caught, "Could not load that ride."));
      } finally {
        if (!cancelled) setSettledRideId(rideId);
      }
    };

    void fetchRide();
    return () => {
      cancelled = true;
    };
  }, [isLoading, user, rideId, router]);

  const handleCancel = async (): Promise<void> => {
    setIsCancelling(true);
    setError(undefined);
    try {
      const response = await apiClient.post<Ride>(`/rides/${rideId}/cancel`);
      setRide(response.data);
    } catch (caught) {
      // A refusal here is a normal outcome, not a failure: the ride may have
      // started between rendering the button and clicking it. The server's
      // explanation is shown as-is.
      setError(
        getErrorMessage(caught, "Could not cancel that ride."),
      );
    } finally {
      setIsCancelling(false);
    }
  };

  /**
   * Joins this ride to an open Tesla's pool along the same route (PRD A2, D7).
   *
   * Whether the ride *can* join is decided on the server each click, because the
   * pool's seat count moves underneath the page. The button is only the offer —
   * and "no open pool yet", "these routes cannot share", and the E1 last-seat
   * refusal are all expected outcomes shown as the server's own words.
   */
  const isJoinable = ride?.status === "REQUESTED" || ride?.status === "MATCHED";

  const handleJoin = async (): Promise<void> => {
    setIsJoining(true);
    setJoinError(undefined);
    try {
      const response = await apiClient.post<Ride>(`/rides/${rideId}/join`);
      setRide(response.data);
    } catch (caught) {
      if (isUnauthorized(caught)) {
        router.replace("/login");
        return;
      }
      setJoinError(getErrorMessage(caught, "Could not join that ride."));
    } finally {
      setIsJoining(false);
    }
  };

  /**
   * The wallet balance, fetched fresh rather than trusted from the session: a
   * passenger who topped up earlier today should see today's number. Loaded only
   * once there is something to pay — a completed, unsettled ride.
   */
  const paymentDue = !!ride && ride.status === "COMPLETED" && ride.payment === null;
  const isPaymentModalOpen = paymentDue && dismissedPaymentFor !== ride.id;

  useEffect(() => {
    if (!ride || ride.status !== "COMPLETED" || ride.payment !== null) return;
    let cancelled = false;

    const loadWallet = async (): Promise<void> => {
      try {
        const wallet = await fetchWalletBalance();
        if (!cancelled) setWallet(wallet);
      } catch (caught) {
        if (cancelled) return;
        if (isUnauthorized(caught)) {
          router.replace("/login");
          return;
        }
        setWallet(null);
      }
    };

    void loadWallet();
    return () => {
      cancelled = true;
    };
  }, [ride, router]);

  /** Settles the ride by the chosen method (US-F2, screen P5). */
  const handlePay = async (): Promise<void> => {
    setIsPaying(true);
    setPaymentError(undefined);
    try {
      const response = await apiClient.post<Ride>(`/rides/${rideId}/pay`, {
        method,
      });
      setRide(response.data);
      // TeslaPay debited the balance; show the new number, not the old one. A
      // failed refresh after a successful payment should not undo the payment.
      try {
        setWallet(await fetchWalletBalance());
      } catch {
        setWallet(null);
      }
    } catch (caught) {
      if (isUnauthorized(caught)) {
        router.replace("/login");
        return;
      }
      // A refusal here is the intended E5 outcome: the server names the shortfall.
      // Cash is still selectable in the method control, which is the fallback.
      setPaymentError(getErrorMessage(caught, "Could not settle that ride."));
    } finally {
      setIsPaying(false);
    }
  };

  /** Simulated funds for the TeslaPay wallet (FR-F3). */
  const handleTopUp = async (): Promise<void> => {
    const amountPoysha = Math.round(topUpTaka * 100);
    if (!Number.isFinite(amountPoysha) || amountPoysha < 1) {
      setTopUpError("Enter a top-up of at least Tk 0.01.");
      return;
    }

    setIsToppingUp(true);
    setTopUpError(undefined);
    try {
      const response = await apiClient.post<Wallet>("/wallet/top-up", {
        amountPoysha,
      });
      setWallet(response.data);
      setTopUpTaka(0);
    } catch (caught) {
      if (isUnauthorized(caught)) {
        router.replace("/login");
        return;
      }
      setTopUpError(getErrorMessage(caught, "Could not top up your wallet."));
    } finally {
      setIsToppingUp(false);
    }
  };

  /** Records the one rating for this ride (US-T1, screen P6). */
  const handleRate = async (): Promise<void> => {
    setIsRating(true);
    setRateError(undefined);
    try {
      const response = await apiClient.post<Ride>(`/rides/${rideId}/rate`, {
        stars,
      });
      setRide(response.data);
    } catch (caught) {
      if (isUnauthorized(caught)) {
        router.replace("/login");
        return;
      }
      setRateError(getErrorMessage(caught, "Could not save your rating."));
    } finally {
      setIsRating(false);
    }
  };

  if (isLoading) {
    return (
      <Layout>
        <p className="text-sm text-ink/60">Checking your session...</p>
      </Layout>
    );
  }

  if (!user) return null;

  return (
    <Layout width="narrow">
      {isLoadingRide ? (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-8 w-1/2" label="Loading this ride" />
          <Panel className="px-7 py-6">
            <Skeleton className="h-4 w-2/3" label="Loading this ride" />
            <Skeleton className="mt-3 h-4 w-1/2" label="Loading this ride" />
          </Panel>
        </div>
      ) : !ride ? (
        <>
          <FormError>{error}</FormError>
          <p className="text-sm text-ink/60">
            That ride is not available. It may belong to another passenger, or it
            may never have existed &mdash; the API does not say which (NFR-1).
          </p>
          <Link
            href="/rides"
            className="inline-flex min-h-[44px] w-fit items-center justify-center rounded-2xl border border-forest/20 px-5 font-display text-sm font-semibold text-forest transition hover:border-forest/35 hover:bg-white/60"
          >
            Back to your rides
          </Link>
        </>
      ) : (
        <>
          <header className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex flex-col gap-1">
              <Eyebrow>Ride detail</Eyebrow>
              <h1 className="font-display flex items-center gap-2 text-2xl font-semibold tracking-tight text-ink">
                <span>{ride.pickupZone.name}</span>
                <span aria-hidden className="text-mint">
                  &rarr;
                </span>
                <span>{ride.destinationZone.name}</span>
              </h1>
              <p className="text-sm text-ink/60">
                Requested {formatTimestamp(ride.createdAt)}
              </p>
            </div>
            <StatusPill status={ride.status} label={ride.statusLabel} />
          </header>

          <Panel as="section" className="animate-rise">
            <div className="flex flex-col gap-4 px-7 py-6">
              <h2 className="font-display text-base font-semibold text-ink">Trip</h2>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                <dt className="text-ink/60">Pickup</dt>
                <dd className="font-medium text-ink">{ride.pickupZone.name}</dd>
                <dt className="text-ink/60">Destination</dt>
                <dd className="font-medium text-ink">
                  {ride.destinationZone.name}
                </dd>
                <dt className="text-ink/60">Seats</dt>
                <dd className="font-medium text-ink">
                  {formatSeats(ride.seatsRequested)}
                </dd>
                <dt className="text-ink/60">Distance</dt>
                <dd className="font-medium tabular-nums text-ink">
                  {formatDistance(ride.distanceKm)} km
                </dd>
              </dl>
            </div>
          </Panel>

          <Panel as="section" className="animate-rise [animation-delay:60ms]">
            <div className="flex flex-col gap-3 px-7 py-6">
              <h2 className="font-display text-base font-semibold text-ink">
                Fare breakdown
              </h2>
              <dl className="flex flex-col gap-1.5 text-sm">
                <div className="flex justify-between">
                  <dt className="text-ink/60">Base fare</dt>
                  <dd className="tabular-nums text-ink">
                    {formatPoysha(ride.baseFarePoysha)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-ink/60">
                    Distance charge ({formatDistance(ride.distanceKm)} km)
                  </dt>
                  <dd className="tabular-nums text-ink">
                    {formatPoysha(ride.distanceChargePoysha)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-ink/60">Seats</dt>
                  <dd className="tabular-nums text-ink">
                    {ride.seatsRequested} seat{ride.seatsRequested === 1 ? "" : "s"}
                  </dd>
                </div>
                <div className="mt-1 flex justify-between border-t border-ink/8 pt-3 font-semibold">
                  <dt className="font-display text-ink">Estimated fare</dt>
                  <dd className="tabular-nums font-display text-ink">
                    {formatPoysha(ride.fareEstimatePoysha)} Taka
                  </dd>
                </div>
              </dl>
              <p className="text-xs text-ink/55">
                A 20% sharing discount applies to the distance charge if your trip
                starts with other passengers.
              </p>
            </div>
          </Panel>

          {/*
            A completed ride continues to the two things left to do (PRD K -> L -> M):
            settle it, then rate the driver. Both panels read their state from
            `ride.payment` / `ride.rating`, so after an action the server's answer
            replaces the form with the record the same render path.
          */}
          {ride.status === "COMPLETED" ? (
            <>
              <Panel as="section" className="animate-rise [animation-delay:80ms]">
                <div className="flex flex-col gap-4 px-7 py-6">
                  <div className="flex flex-col gap-1">
                    <h2 className="font-display text-base font-semibold text-ink">
                      {ride.payment ? "Payment" : "Settle this ride"}
                    </h2>
                    <p className="text-sm text-ink/60">
                      {ride.payment
                        ? "This ride is settled."
                        : "The exact fare was fixed when the trip started and no longer changes."}
                    </p>
                  </div>

                  {ride.payment ? (
                    <div className="flex flex-col gap-1.5 rounded-2xl bg-paper/70 px-4 py-3 text-sm">
                      <div className="flex justify-between">
                        <span className="text-ink/60">Paid by</span>
                        <span className="font-medium text-ink">
                          {ride.payment.method === "TESLAPAY"
                            ? "TeslaPay"
                            : "Cash"}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-ink/60">Amount</span>
                        <span className="font-medium tabular-nums text-ink">
                          {formatPoysha(ride.payment.amountPoysha)} Taka
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-ink/60">Paid</span>
                        <span className="font-medium text-ink">
                          {formatTimestamp(ride.payment.paidAt)}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <>
                      <dl className="flex flex-col gap-1.5 text-sm">
                        <div className="flex justify-between">
                          <dt className="text-ink/60">Final fare</dt>
                          <dd className="font-semibold tabular-nums text-ink">
                            {formatPoysha(ride.fareFinalPoysha ?? 0)} Taka
                          </dd>
                        </div>
                        <div className="flex justify-between">
                          <dt className="text-ink/60">TeslaPay balance</dt>
                          <dd className="font-medium tabular-nums text-ink">
                            {wallet
                              ? `${formatPoysha(wallet.balancePoysha)} Taka`
                              : "—"}
                          </dd>
                        </div>
                      </dl>

                      {/*
                        The same segmented control as capacity on the Tesla page:
                        two valid methods, one click each. Cash is always listed,
                        because the shortfall path (E5) has to leave it one click
                        away rather than hidden behind an error.
                      */}
                      <fieldset className="flex flex-col gap-2">
                        <legend className="font-display text-sm font-medium text-ink">
                          Pay by
                        </legend>
                        <div
                          role="group"
                          aria-label="Payment method"
                          className="grid grid-cols-2 gap-1.5"
                        >
                          {(["CASH", "TESLAPAY"] as const).map((option) => {
                            const selected = method === option;
                            return (
                              <button
                                key={option}
                                type="button"
                                onClick={() => setMethod(option)}
                                aria-pressed={selected}
                                className={`min-h-[48px] rounded-2xl border font-display text-sm font-semibold transition active:scale-[.98] ${
                                  selected
                                    ? "border-mint bg-mint text-ink shadow-[0_10px_24px_rgba(112,196,168,0.28)]"
                                    : "border-ink/14 bg-white/70 text-ink/70 hover:border-mint/55 hover:bg-white"
                                }`}
                              >
                                {option === "TESLAPAY" ? "TeslaPay" : "Cash"}
                              </button>
                            );
                          })}
                        </div>
                      </fieldset>

                      <FormError>{paymentError}</FormError>

                      {method === "TESLAPAY" &&
                      (ride.fareFinalPoysha ?? 0) -
                        (wallet?.balancePoysha ?? 0) >
                        0 ? (
                        <p className="text-xs font-medium text-destructive">
                          Your balance is short by{" "}
                          {formatPoysha(
                            (ride.fareFinalPoysha ?? 0) -
                              (wallet?.balancePoysha ?? 0),
                          )}{" "}
                          Taka. Top up below, or pay by Cash.
                        </p>
                      ) : null}

                      {method === "TESLAPAY" ? (
                        <div className="flex flex-col gap-2.5 rounded-2xl bg-paper/70 px-4 py-3.5">
                          <p className="font-display text-sm font-medium text-ink">
                            Top up your wallet
                          </p>
                          <p className="text-xs text-ink/55">
                            Simulated funds — there is no card or gateway behind
                            this (PRD §9.2).
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {TOP_UP_PRESETS_TAKA.map((preset) => (
                              <button
                                key={preset}
                                type="button"
                                onClick={() => setTopUpTaka(preset)}
                                className="min-h-[36px] rounded-xl border border-ink/14 bg-white/70 px-3 font-display text-xs font-semibold text-forest/80 transition hover:border-mint/55 hover:bg-white active:scale-[.98]"
                              >
                                +Tk {preset}
                              </button>
                            ))}
                          </div>
                          <div className="flex items-start gap-2">
                            <div className="w-full">
                              <TextInput
                                label="Top-up amount"
                                name="topUpTaka"
                                type="number"
                                min={1}
                                step={100}
                                value={topUpTaka === 0 ? "" : String(topUpTaka)}
                                onChange={(event) =>
                                  setTopUpTaka(Number(event.target.value))
                                }
                                hint="In Taka; converted to poysha for the wallet."
                              />
                            </div>
                            <button
                              type="button"
                              disabled={isToppingUp}
                              onClick={() => void handleTopUp()}
                              className="inline-flex min-h-[50px] items-center justify-center rounded-2xl border border-forest/20 bg-transparent px-5 font-display text-sm font-semibold text-forest transition hover:border-forest/35 hover:bg-white/60 active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-55"
                            >
                              {isToppingUp ? "Adding..." : "Add funds"}
                            </button>
                          </div>
                          <FormError>{topUpError}</FormError>
                        </div>
                      ) : null}

                      <button
                        type="button"
                        disabled={isPaying}
                        onClick={() => void handlePay()}
                        className={actionClass}
                      >
                        {isPaying
                          ? "Settling..."
                          : `Pay ${formatPoysha(
                              ride.fareFinalPoysha ?? 0,
                            )} Taka by ${
                              method === "TESLAPAY" ? "TeslaPay" : "Cash"
                            }`}
                      </button>
                      <p className="text-xs text-ink/55">
                        TeslaPay uses your balance; Cash never needs one, so it is
                        always the fallback.
                      </p>
                    </>
                  )}
                </div>
              </Panel>

              <Panel as="section" className="animate-rise [animation-delay:100ms]">
                <div className="flex flex-col gap-4 px-7 py-6">
                  <div className="flex flex-col gap-1">
                    <h2 className="font-display text-base font-semibold text-ink">
                      Rate your driver
                    </h2>
                    <p className="text-sm text-ink/60">
                      {ride.rating
                        ? "Thanks — your rating for this ride is recorded."
                        : "One rating per completed ride. Pick 1 to 5, then submit."}
                    </p>
                  </div>

                  {ride.rating ? (
                    <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-paper/70 px-4 py-3 text-sm">
                      <span aria-hidden className="flex gap-0.5 text-base">
                        <span className="text-mint">
                          {"★".repeat(ride.rating.stars)}
                        </span>
                        {ride.rating.stars < 5 ? (
                          <span className="text-ink/20">
                            {"☆".repeat(5 - ride.rating.stars)}
                          </span>
                        ) : null}
                      </span>
                      <span className="text-ink/60">
                        You rated {ride.rating.stars} of 5 &middot;{" "}
                        {formatTimestamp(ride.rating.ratedAt)}
                      </span>
                    </div>
                  ) : (
                    <>
                      <div
                        role="group"
                        aria-label="Driver rating"
                        className="flex gap-1.5"
                      >
                        {[1, 2, 3, 4, 5].map((star) => {
                          const selected = stars >= star;
                          return (
                            <button
                              key={star}
                              type="button"
                              aria-label={`${star} star${star === 1 ? "" : "s"}`}
                              aria-pressed={stars === star}
                              onClick={() => setStars(star)}
                              className={`size-11 rounded-2xl text-lg transition active:scale-[.98] ${
                                selected
                                  ? "bg-mint text-ink shadow-[0_10px_20px_rgba(112,196,168,0.26)]"
                                  : "border border-ink/14 bg-white/70 text-ink/35 hover:border-mint/55 hover:text-mint"
                              }`}
                            >
                              ★
                            </button>
                          );
                        })}
                      </div>

                      <FormError>{rateError}</FormError>

                      <button
                        type="button"
                        disabled={stars === 0 || isRating}
                        onClick={() => void handleRate()}
                        className={actionClass}
                      >
                        {isRating
                          ? "Saving..."
                          : stars === 0
                            ? "Select 1 to 5 stars"
                            : `Submit ${stars}-star rating`}
                      </button>
                      {/*
                        A rating is per ride, so once yours is in it cannot be
                        changed or withdrawn — the ride detail shows the record.
                      */}
                      <p className="text-xs text-ink/55">
                        Each completed ride earns at most one rating.
                      </p>
                    </>
                  )}
                </div>
              </Panel>
              <Modal
                open={isPaymentModalOpen}
                onClose={() => setDismissedPaymentFor(ride.id)}
                title="Settle this ride"
                width="narrow"
              >
                <dl className="flex flex-col gap-1.5 text-sm">
                  <div className="flex justify-between">
                    <dt className="text-ink/60">Final fare</dt>
                    <dd className="font-semibold tabular-nums text-ink">
                      {formatPoysha(ride.fareFinalPoysha ?? 0)} Taka
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-ink/60">TeslaPay balance</dt>
                    <dd className="font-medium tabular-nums text-ink">
                      {wallet
                        ? `${formatPoysha(wallet.balancePoysha)} Taka`
                        : "—"}
                    </dd>
                  </div>
                </dl>

                <fieldset className="flex flex-col gap-2">
                  <legend className="font-display text-sm font-medium text-ink">
                    Pay by
                  </legend>
                  <div
                    role="group"
                    aria-label="Payment method"
                    className="grid grid-cols-2 gap-1.5"
                  >
                    {(["CASH", "TESLAPAY"] as const).map((option) => {
                      const selected = method === option;
                      return (
                        <button
                          key={option}
                          type="button"
                          onClick={() => setMethod(option)}
                          aria-pressed={selected}
                          className={`min-h-[48px] rounded-2xl border font-display text-sm font-semibold transition active:scale-[.98] ${
                            selected
                              ? "border-mint bg-mint text-ink shadow-[0_10px_24px_rgba(112,196,168,0.28)]"
                              : "border-ink/14 bg-white/70 text-ink/70 hover:border-mint/55 hover:bg-white"
                          }`}
                        >
                          {option === "TESLAPAY" ? "TeslaPay" : "Cash"}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>

                <FormError>{paymentError}</FormError>

                {method === "TESLAPAY" &&
                (ride.fareFinalPoysha ?? 0) -
                  (wallet?.balancePoysha ?? 0) >
                  0 ? (
                  <p className="text-xs font-medium text-destructive">
                    Your balance is short by{" "}
                    {formatPoysha(
                      (ride.fareFinalPoysha ?? 0) -
                        (wallet?.balancePoysha ?? 0),
                    )}{" "}
                    Taka. Top up below, or pay by Cash.
                  </p>
                ) : null}

                {method === "TESLAPAY" ? (
                  <div className="flex flex-col gap-2.5 rounded-2xl bg-paper/70 px-4 py-3.5">
                    <p className="font-display text-sm font-medium text-ink">
                      Top up your wallet
                    </p>
                    <p className="text-xs text-ink/55">
                      Simulated funds — there is no card or gateway behind
                      this (PRD §9.2).
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {TOP_UP_PRESETS_TAKA.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setTopUpTaka(preset)}
                          className="min-h-[36px] rounded-xl border border-ink/14 bg-white/70 px-3 font-display text-xs font-semibold text-forest/80 transition hover:border-mint/55 hover:bg-white active:scale-[.98]"
                        >
                          +Tk {preset}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-start gap-2">
                      <div className="w-full">
                        <TextInput
                          label="Top-up amount"
                          name="topUpTaka"
                          type="number"
                          min={1}
                          step={100}
                          value={topUpTaka === 0 ? "" : String(topUpTaka)}
                          onChange={(event) =>
                            setTopUpTaka(Number(event.target.value))
                          }
                          hint="In Taka; converted to poysha for the wallet."
                        />
                      </div>
                      <button
                        type="button"
                        disabled={isToppingUp}
                        onClick={() => void handleTopUp()}
                        className="inline-flex min-h-[50px] items-center justify-center rounded-2xl border border-forest/20 bg-transparent px-5 font-display text-sm font-semibold text-forest transition hover:border-forest/35 hover:bg-white/60 active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-55"
                      >
                        {isToppingUp ? "Adding..." : "Add funds"}
                      </button>
                    </div>
                    <FormError>{topUpError}</FormError>
                  </div>
                ) : null}

                <button
                  type="button"
                  disabled={isPaying}
                  onClick={() => void handlePay()}
                  className={actionClass}
                >
                  {isPaying
                    ? "Settling..."
                    : `Pay ${formatPoysha(
                        ride.fareFinalPoysha ?? 0,
                      )} Taka by ${
                        method === "TESLAPAY" ? "TeslaPay" : "Cash"
                      }`}
                </button>
                <p className="text-xs text-ink/55">
                  TeslaPay uses your balance; Cash never needs one, so it is
                  always the fallback.
                </p>
              </Modal>
            </>
          ) : null}

          {isJoinable ? (
            <Panel as="section" className="animate-rise [animation-delay:80ms]">
              <div className="flex flex-col gap-3 px-7 py-6">
                <div className="flex flex-col gap-1">
                  <h2 className="font-display text-base font-semibold text-ink">
                    Get aboard
                  </h2>
                  <p className="text-sm text-ink/60">
                    If a Tesla is already carrying riders on your route, joining
                    takes the next free seat. Otherwise a driver accepts your
                    request from their feed.
                  </p>
                </div>
                {/*
                  A join is self-service (D7), so its refusals are ordinary
                  outcomes and are shown here, on the action they concern, rather
                  than inheriting the page's shared error line.
                */}
                <FormError>{joinError}</FormError>
                <button
                  type="button"
                  disabled={isJoining}
                  onClick={() => void handleJoin()}
                  className="inline-flex min-h-[50px] w-full items-center justify-center rounded-2xl bg-mint px-6 font-display text-sm font-semibold text-ink shadow-[0_10px_24px_color-mix(in_oklab,var(--color-mint)_28%,transparent)] transition hover:translate-y-[-2px] hover:shadow-[0_14px_30px_color-mix(in_oklab,var(--color-mint)_36%,transparent)] active:translate-y-0 active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-55"
                >
                  {isJoining ? "Joining..." : "Join an open Tesla"}
                </button>
                <p className="text-xs text-ink/55">
                  Once a Tesla carries you, your ride becomes Accepted and the
                  seat is yours until you cancel it.
                </p>
              </div>
            </Panel>
          ) : ride.status === "ACCEPTED" ? (
            <Panel as="section" className="animate-rise [animation-delay:80ms]">
              <div className="flex flex-col gap-1 px-7 py-6">
                <h2 className="font-display text-base font-semibold text-ink">
                  Seat reserved
                </h2>
                <p className="text-sm text-ink/60">
                  A Tesla now carries you. Watch this ride&rsquo;s history for what
                  happens next.
                </p>
              </div>
            </Panel>
          ) : null}

          <Panel as="section" className="animate-rise [animation-delay:120ms]">
            <div className="flex flex-col gap-3 px-7 py-6">
              <h2 className="font-display text-base font-semibold text-ink">
                Status history
              </h2>
              {/*
                Recorded as it happened rather than derived from the current
                status, so the entries cannot disagree with each other.
              */}
              <ol className="flex flex-col gap-3">
                {ride.statusHistory.map((entry) => (
                  <li key={entry.id} className="flex items-start gap-3 text-sm">
                    <span
                      aria-hidden="true"
                      className="mt-1.5 size-2 shrink-0 rounded-full bg-mint"
                    />
                    {/*
                      Each entry is described with its own label and timestamp.
                      Using the ride's current label here would relabel an old
                      entry every time the status changed.
                    */}
                    <span className="flex flex-col gap-0.5">
                      <span className="text-ink">
                        {entry.statusLabel}{" "}
                        <span className="text-ink/55">
                          &middot; {formatTimestamp(entry.changedAt)}
                        </span>
                      </span>
                      {/*
                        A driver handing the trip back lands the ride in
                        `REQUESTED`, the same state a fresh request occupies, so
                        the transition alone would not tell the passenger why.
                        The API supplies the sentence and it is rendered verbatim.
                      */}
                      {entry.reason ? (
                        <span className="text-xs text-ink/70">
                          {entry.reason}
                        </span>
                      ) : null}
                    </span>
                  </li>
                ))}
              </ol>
              {ride.status === "CANCELLED" ? (
                <p className="text-xs text-ink/55">
                  This ride was cancelled. The entries above are the record of it.
                </p>
              ) : null}
            </div>
          </Panel>

          <FormError>{error}</FormError>

          {ride.cancellable ? (
            <button
              type="button"
              onClick={() => void handleCancel()}
              disabled={isCancelling}
              className="inline-flex min-h-[50px] w-full items-center justify-center rounded-2xl border border-destructive/35 bg-transparent px-6 font-display text-sm font-semibold text-destructive transition hover:border-destructive/60 hover:bg-destructive/6 active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-55"
            >
              {isCancelling ? "Cancelling..." : "Cancel this ride"}
            </button>
          ) : (
            <p className="text-xs text-ink/55">
              This ride can no longer be cancelled.
            </p>
          )}

          <Link
            href="/rides"
            className="w-fit font-display text-sm font-semibold text-forest underline decoration-mint decoration-2 underline-offset-4 hover:decoration-forest"
          >
            Back to your rides
          </Link>
        </>
      )}
    </Layout>
  );
};

export default RideDetailPage;