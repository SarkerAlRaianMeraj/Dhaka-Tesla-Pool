/**
 * Rate limiting, in one place so the tiers cannot drift apart.
 *
 * ## Why the MVP carries a limiter at all
 *
 * A ride-hailing API has two endpoints worth hammering and many that cost a
 * database round trip: `register` and `login` can be brute-forced, and every
 * authenticated read is work. The rates are deliberately loose — this is a coarse
 * guard against a runaway client or a script, not a WAF — and the two numbers a
 * deployment can tune (window and ceiling) are environment variables
 * (`RATE_LIMIT_TTL_MS`, `RATE_LIMIT_MAX`).
 *
 * ## Why it is in-memory, and what that costs
 *
 * Counters live in the process (the throttler's default storage). That makes the
 * limit exact for the single instance the MVP runs (D8) and *approximate* the
 * moment the API is replicated: N replicas allow roughly N times the ceiling
 * until a shared store is introduced. That is stated in `docs/decisions.md` D35 as
 * a known scaling trade-off rather than hidden, and it is the same single-node
 * assumption the in-process matching sweep already makes.
 *
 * ## Why authentication gets its own tier
 *
 * A wrong password and an anonymous request are the same shape to the limiter, so
 * the credential routes are tightened independently of the read ceiling. The
 * window is fixed here rather than read from configuration because a decorator
 * argument cannot depend on runtime configuration; the global tier is the one a
 * deployment tunes.
 */
export const RATE_LIMIT_MESSAGE =
  'Too many requests from this address. Please wait a moment and try again.';

/** The auth tier: ten attempts a minute. */
export const AUTH_THROTTLE_TTL_MS = 60_000;
export const AUTH_THROTTLE_MAX = 10;

/**
 * Spread onto a credentials route with `@Throttle(AUTH_THROTTLE)`.
 *
 * Named `default` to override the one globally registered throttler. A second
 * named tier would leave the global one running alongside it, and the request
 * would then have to pass both.
 */
export const AUTH_THROTTLE: Record<string, { limit: number; ttl: number }> = {
  default: { limit: AUTH_THROTTLE_MAX, ttl: AUTH_THROTTLE_TTL_MS },
};
