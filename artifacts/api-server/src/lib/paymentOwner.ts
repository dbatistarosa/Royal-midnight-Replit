/** Did this payment buy a booking that belongs to this account? Knowing the id
 *  of someone else's payment must not be enough to save its card. */
export function cardOwnerMatches(
  intent: { metadata: Record<string, string> },
  booking: { id: number; userId: number | null } | undefined,
  userId: number,
): boolean {
  return booking != null && intent.metadata["bookingId"] === String(booking.id) && booking.userId === userId;
}
