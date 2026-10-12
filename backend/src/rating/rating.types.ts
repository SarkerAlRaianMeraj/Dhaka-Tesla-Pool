/**
 * One recorded rating (US-T1), as the passenger who gave it sees it.
 *
 * `stars` is 1-5 and validated by the database as well as the DTO, so an
 * out-of-range value cannot exist to be rendered as a badge the UI cannot draw.
 */
export type RatingView = {
  stars: number;
  ratedAt: Date;
};

/**
 * A driver's aggregate over every rating they have received (US-T1: "shown on
 * the driver's profile").
 *
 * `averageStars` is `null` rather than `0` for a driver nobody has rated yet:
 * "no rating" and "one star" must not render the same, and a fresh driver should
 * not look like a badly rated one. `ratingCount` is carried so the average is
 * never read as a promise from a single data point.
 */
export type DriverRatingView = {
  averageStars: number | null;
  ratingCount: number;
};
