import { RideStatus } from '../common/enums/ride-status.enum';
import { PaymentView } from '../payment/payment.types';
import { RatingView } from '../rating/rating.types';
import { ZoneView } from '../zone/zone.service';

/**
 * A zone as it appears inside a ride.
 *
 * `ZoneView` minus `corridors`: a ride's zones are loaded through their foreign keys
 * without the corridor join, because no Phase 2 screen shows a ride's corridors.
 * Declaring the narrower type keeps the response honest — shipping `corridors: []`
 * would read as "this ride has no corridors" rather than "this view omits them".
 */
export type RideZoneView = Omit<ZoneView, 'corridors'>;

/**
 * What the API returns for a fare preview.
 *
 * Named `QuoteView` rather than `FareView` because it quotes a fare; it does not
 * create one and nothing is persisted (FR-P2.2, FR-F1).
 *
 * `poolDiscountPoysha` is reported as 0 and `pooled` as false because occupancy is
 * unknowable at request time — the discount is applied once at `STARTED`. Including
 * the field at 0 rather than omitting it keeps the response shape identical to the
 * breakdown shown at `STARTED` later, so one component can render both.
 */
export type QuoteView = {
  distanceKm: number;
  baseFarePoysha: number;
  distanceChargePoysha: number;
  poolDiscountPoysha: number;
  fareEstimatePoysha: number;
  seatsRequested: number;
  pooled: boolean;
};

/** One line of a ride's state history. */
export type RideStatusHistoryView = {
  id: string;
  fromStatus: RideStatus | null;
  toStatus: RideStatus;
  statusLabel: string;
  /**
   * The server's own sentence for a change the state name cannot explain (E4).
   *
   * Supplied as finished copy rather than a code, so the screen renders what the
   * server recorded instead of mapping an event back into words of its own.
   */
  reason: string | null;
  changedAt: Date;
};

/**
 * A ride as the passenger sees it.
 *
 * `distanceKm` and `fareEstimatePoysha` are echoed back on every read, including
 * the detail and list screens, so the breakdown a passenger disputes can be shown
 * from the ride itself rather than recomputed against a fare rule that may since
 * have changed.
 */
export type RideView = {
  id: string;
  passengerId: string;
  pickupZone: RideZoneView;
  destinationZone: RideZoneView;
  seatsRequested: number;
  distanceKm: number;
  baseFarePoysha: number;
  distanceChargePoysha: number;
  /**
   * The solo estimate shown at request time and never rewritten (US-F3).
   *
   * `null` in `fareFinalPoysha` means this is still the fare in force; once the
   * trip starts, the final fare is the one that applies and this remains as the
   * "before" half of the change history US-F3 asks for.
   */
  fareEstimatePoysha: number;
  /**
   * The final, discounted fare, frozen at `STARTED`; `null` until then (PRD §6.2).
   *
   * A separate field rather than an overwrite of `fareEstimatePoysha`, because a
   * passenger whose fare changes at `STARTED` must be able to see that it changed
   * rather than have the earlier number quietly replaced.
   */
  fareFinalPoysha: number | null;
  /** The sharing discount taken at `STARTED`; 0 before, and 0 on a solo trip. */
  poolDiscountPoysha: number;
  /**
   * The settlement, `null` until the ride has been paid (US-F2, screen P5).
   *
   * Embedded so the detail screen can render "payment due / paid by Cash /
   * paid by TeslaPay" from the same fetch that renders the fare — no second set
   * of endpoints that could drift out of step with the ride.
   */
  payment: PaymentView | null;
  /**
   * The passenger's own rating of the driver, `null` until given (US-T1).
   *
   * `ratingCount` is deliberately not here: how many *other* people rated the
   * driver is the driver's profile's business, not a figure one passenger can
   * use to verify anything about their own ride (NFR-1).
   */
  rating: RatingView | null;
  status: RideStatus;
  statusLabel: string;
  cancellable: boolean;
  statusHistory: RideStatusHistoryView[];
  createdAt: Date;
  updatedAt: Date;
};
