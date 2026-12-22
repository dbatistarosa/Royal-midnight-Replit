/** Did this payment buy a booking that belongs to this account? Knowing the id
 *  of someone else's payment must not be enough to save its card. */
export function cardOwnerMatches(
  intent: { metadata: Record<string, string> },
  booking: { id: number; userId: number | null } | undefined,
  userId: number,
): boolean {
  return booking != null && intent.metadata["bookingId"] === String(booking.id) && booking.userId === userId;
}

/** The account whose saved card pays what comes after the trip: an assistant
 *  who books for a traveler pays with their own card, never the traveler's. */
export function bookingPayerId(booking: { userId: number | null; bookedByUserId: number | null }): number | null {
  return booking.bookedByUserId ?? booking.userId;
}
