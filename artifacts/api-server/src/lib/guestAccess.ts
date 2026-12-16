import crypto from "node:crypto";

/**
 * Second factor for managing a booking without an account: besides the secret
 * tracking link, the passenger must type the email the booking was made with.
 * A forwarded or leaked link alone cannot cancel or claim the booking.
 */
export function emailMatches(booking: { passengerEmail: string }, email: unknown): boolean {
  if (typeof email !== "string" || !email.trim() || !booking.passengerEmail) return false;
  const a = Buffer.from(booking.passengerEmail.trim().toLowerCase());
  const b = Buffer.from(email.trim().toLowerCase());
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
