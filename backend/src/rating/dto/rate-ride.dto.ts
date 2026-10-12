import { IsInt, Max, Min } from 'class-validator';

/**
 * A passenger's rating of the driver after a completed ride (US-T1, screen P6).
 *
 * The range is enforced here for the readable 400 and again by a CHECK
 * constraint for the row, because "recorded once" and "in range" are promises
 * about the table, not about this DTO being the only caller forever.
 */
export class RateRideDto {
  @IsInt({ message: 'stars must be a whole number' })
  @Min(1, { message: 'stars must be between 1 and 5' })
  @Max(5, { message: 'stars must be between 1 and 5' })
  stars: number;
}
