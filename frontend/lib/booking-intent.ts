import { z } from "zod";

/**
 * A route chosen on the landing page before signing in, carried through `/login`
 * to the booking form as `?from=<zone>&to=<zone>&riders=<seats>`.
 *
 * Only the shape is checked here. Whether `from` and `to` are real zones is
 * decided by the booking form against the server's zone list, so a stale or
 * hand-edited link falls back to the form's defaults instead of failing.
 */
const zoneCode = z.string().regex(/^[a-z0-9_]{1,40}$/);

const bookingIntentSchema = z
  .object({
    from: zoneCode,
    to: zoneCode,
    riders: z.coerce.number().int().min(1).max(3),
  })
  .refine((intent) => intent.from !== intent.to);

export type BookingIntent = z.infer<typeof bookingIntentSchema>;

/** The intent in a query string, or `null` if it is missing or malformed. */
export const parseBookingIntent = (search: string): BookingIntent | null => {
  const params = new URLSearchParams(search);
  const result = bookingIntentSchema.safeParse({
    from: params.get("from") ?? undefined,
    to: params.get("to") ?? undefined,
    riders: params.get("riders") ?? undefined,
  });
  return result.success ? result.data : null;
};

/** The intent as a query string, for passing it on. */
export const bookingIntentQuery = ({ from, to, riders }: BookingIntent): string =>
  `?${new URLSearchParams({ from, to, riders: String(riders) })}`;
