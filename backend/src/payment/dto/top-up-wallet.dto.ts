import { IsInt, Max, Min } from 'class-validator';

/**
 * A simulated top-up of the caller's own wallet (FR-F3).
 *
 * There is no gateway and no card, so the amount is the only input. It is an
 * integer number of poysha, never a decimal, for the same reason every other
 * amount is (FR-F2) — and it is bounded so a typo cannot mint a balance that
 * makes the demo's arithmetic meaningless.
 *
 * The ceiling is deliberately far above any seeded fare; it exists to catch
 * `1e9`-style mistakes, not to model a real top-up limit.
 */
export class TopUpWalletDto {
  @IsInt({ message: 'amountPoysha must be a whole number of poysha' })
  @Min(1, { message: 'amountPoysha must be at least 1 poysha' })
  @Max(10_000_000, {
    message: 'amountPoysha must not exceed 10,000,000 poysha (Tk 100,000.00)',
  })
  amountPoysha: number;
}
