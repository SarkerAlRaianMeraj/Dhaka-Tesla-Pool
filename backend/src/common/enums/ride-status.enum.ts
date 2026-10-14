/**
 * The ride lifecycle, exactly as published in `PRD_Dhaka_Tesla_Pool.md` §5.2 and
 * §6.4.
 *
 * Phase 2 can only enter `REQUESTED` and `CANCELLED`; the intermediate states exist
 * here from the start so the column's CHECK constraint, the API's vocabulary, and
 * the audit trail all speak the same language from the first migration. Adding a
 * state later then costs one enum member rather than a data migration.
 */
export enum RideStatus {
  REQUESTED = 'REQUESTED',
  MATCHED = 'MATCHED',
  ACCEPTED = 'ACCEPTED',
  DRIVER_ARRIVED = 'DRIVER_ARRIVED',
  STARTED = 'STARTED',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
}

/**
 * The states a passenger may cancel from (PRD §6.4).
 *
 * `STARTED` is deliberately absent: once the trip is under way the passenger has
 * been picked up, and cancelling would strand the driver. `COMPLETED` and
 * `CANCELLED` are terminal and equally absent.
 */
export const CANCELLABLE_RIDE_STATUSES: readonly RideStatus[] = [
  RideStatus.REQUESTED,
  RideStatus.MATCHED,
  RideStatus.ACCEPTED,
  RideStatus.DRIVER_ARRIVED,
];

export const isCancellableRideStatus = (status: RideStatus): boolean =>
  CANCELLABLE_RIDE_STATUSES.includes(status);

/**
 * The states a seat may be claimed from: a ride nobody has been assigned yet
 * (PRD §5.2 and §5.3).
 *
 * `MATCHED` means a Tesla was identified; `REQUESTED` means it has not, and a
 * driver may still accept such a ride because doing so is what creates the pool
 * (PRD §5.3 `D -> E -> G`). Both therefore admit a claim, and everything after
 * `ACCEPTED` does not — a second driver cannot claim a seat that is already held.
 *
 * Deliberately the complement of neither `CANCELLABLE` nor anything else: these
 * are three separate questions about a lifecycle, and collapsing them into one
 * shared list would make adding a state a change with four meanings.
 */
export const CLAIMABLE_RIDE_STATUSES: readonly RideStatus[] = [
  RideStatus.REQUESTED,
  RideStatus.MATCHED,
];

export const isClaimableRideStatus = (status: RideStatus): boolean =>
  CLAIMABLE_RIDE_STATUSES.includes(status);

/**
 * The states a driver may hand their whole trip back from (PRD §5.2 E4).
 *
 * The driver's window is narrower than the passenger's: a driver can only release
 * a trip they are genuinely holding, so `REQUESTED` and `MATCHED` — states that
 * mean *no driver yet* — are not theirs to cancel (a claimable ride is simply not
 * accepted, not cancelled).
 *
 * `DRIVER_ARRIVED` is deliberately included. E4 is written as "cancels / no-shows
 * before arrival", and a no-show is exactly a driver standing at the pickup after
 * having marked arrived, with the passenger never appearing. Excluding it would
 * leave that driver with no way to release the seat and no way to go offline
 * (`hasAssignedPassengers` reads open pools). `STARTED` is excluded for the same
 * reason the passenger's list excludes it: the rider is aboard, and handing the
 * trip back would strand them mid-journey.
 *
 * Its own list rather than a slice of `CANCELLABLE`, for the reason stated there:
 * "may I withdraw my request?" and "may I hand back the trip I took?" are
 * different questions, and a state added later could change one and not the
 * other.
 */
export const DRIVER_CANCELLABLE_RIDE_STATUSES: readonly RideStatus[] = [
  RideStatus.ACCEPTED,
  RideStatus.DRIVER_ARRIVED,
];

export const isDriverCancellableRideStatus = (status: RideStatus): boolean =>
  DRIVER_CANCELLABLE_RIDE_STATUSES.includes(status);

/**
 * What the passenger is told when their driver hands the trip back (PRD E4).
 *
 * One string, written by the server into the status history and rendered verbatim
 * by the passenger's tracker — the same discipline as `statusLabel`, so the two
 * screens cannot describe the same event in two different ways.
 */
export const DRIVER_CANCELLED_REASON =
  'Your driver cancelled. The ride is back in the pool, and we are finding another Tesla.';

/**
 * The states that end a ride's life (PRD §5.2).
 *
 * `COMPLETED` and `CANCELLED` are equally final: a passenger whose trip finished
 * and a passenger who withdrew it are both free to request again. Every other
 * state is still "open" — it holds a promise or a seat — so the one-open-request
 * rule is defined as the complement of this list, not as a third list of its own.
 *
 * Deliberately not derived from `CANCELLABLE` or `CLAIMABLE`: those answer "may I
 * cancel this?" and "may a driver claim this?", which are different questions
 * about the same lifecycle. Adding a state could change one answer without
 * changing the others, and a shared list would make that a single edit with
 * three meanings.
 */
export const TERMINAL_RIDE_STATUSES: readonly RideStatus[] = [
  RideStatus.COMPLETED,
  RideStatus.CANCELLED,
];

export const isTerminalRideStatus = (status: RideStatus): boolean =>
  TERMINAL_RIDE_STATUSES.includes(status);

/**
 * Plain-language labels for the passenger, per the messaging rules in PRD §5.6.
 *
 * A bare `DRIVER_ARRIVED` tells a passenger nothing about what to do next, which is
 * the whole complaint the tracker screen exists to fix.
 */
export const RIDE_STATUS_LABELS: Record<RideStatus, string> = {
  [RideStatus.REQUESTED]: 'Waiting for a Tesla',
  [RideStatus.MATCHED]: 'Finding your Tesla',
  [RideStatus.ACCEPTED]: 'Seat reserved, fare frozen',
  [RideStatus.DRIVER_ARRIVED]: 'Your driver has arrived',
  [RideStatus.STARTED]: 'On the way',
  [RideStatus.COMPLETED]: 'Completed',
  [RideStatus.CANCELLED]: 'Cancelled',
};
