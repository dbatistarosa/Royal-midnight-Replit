import { db, bookingItineraryStopsTable, bookingsTable, driversTable } from "@workspace/db";
import { and, eq, isNull, sql } from "drizzle-orm";
import { sendTripCompletionEmail } from "./mailer.js";
import { getGoogleReviewUrl } from "./googleReview.js";
import { maybeRewardReferrerForCompletedRide } from "./referrals.js";
import { rows, type Transaction } from "./durability.js";

/** Called inside the status transaction by both driver and administrative completion. */
export async function recordTripCompletion(tx: Transaction, booking: { id: number; driverId: number | null }) {
  const inserted = rows(await tx.execute(sql`INSERT INTO app_jobs(key,kind,booking_id)
    VALUES(${'trip-completion:' + booking.id},'trip-completion',${booking.id})
    ON CONFLICT DO NOTHING RETURNING key`));
  // A previously completed/reopened trip still represents one performed ride.
  if (inserted.length && booking.driverId != null) {
    await tx.update(driversTable).set({ totalRides: sql`${driversTable.totalRides} + 1` })
      .where(eq(driversTable.id, booking.driverId));
  }
}

type Completion = {
  bookingId: number;
  driverId: number;
  endedAt: Date;
  extraCharge: number;
  totalPrice: number;
  breakdown?: { fare: number; taxAmount: number; cardProcessingFee: number; minutes: number };
};

/** The CAS, counter, money breakdown and retryable notification commit together. */
export async function commitTripCompletion(input: Completion, existingTx?: Transaction) {
  const commit = async (tx: Transaction) => {
    const [updated] = await tx.update(bookingsTable).set({
      status: "completed", tripEndedAt: input.endedAt,
      extraCharge: String(input.extraCharge), totalPrice: String(input.totalPrice),
      updatedAt: input.endedAt,
    }).where(and(eq(bookingsTable.id, input.bookingId),
      eq(bookingsTable.driverId, input.driverId), eq(bookingsTable.status, "in_progress"))).returning();
    if (!updated) return undefined;
    if (input.breakdown) {
      const b = input.breakdown;
      await tx.execute(sql`UPDATE bookings SET overage_fare=${b.fare}, overage_tax=${b.taxAmount},
        overage_card_fee=${b.cardProcessingFee}, overage_minutes=${b.minutes} WHERE id=${input.bookingId}`);
    }
    // Ending the trip is arriving. The driver apps have no separate button for
    // the final destination, and requiring it left hourly trips impossible to
    // end from a phone while the passenger's clock kept running.
    if (updated.charterMode === "hourly") {
      await tx.update(bookingItineraryStopsTable)
        .set({ arrivedAt: input.endedAt, arrivedByDriverId: input.driverId, updatedAt: input.endedAt })
        .where(and(eq(bookingItineraryStopsTable.bookingId, input.bookingId),
          eq(bookingItineraryStopsTable.kind, "final"), isNull(bookingItineraryStopsTable.arrivedAt)));
    }
    await recordTripCompletion(tx, updated);
    return updated;
  };
  return existingTx ? commit(existingTx) : db.transaction(commit);
}

/** Invoked under the worker's payment lock and stable mail deduplication scope. */
export async function notifyTripCompletion(bookingId: number) {
  const [b] = await db.select().from(bookingsTable).where(eq(bookingsTable.id, bookingId));
  if (!b || b.status !== "completed") return;
  await sendTripCompletionEmail({
    id: b.id, passengerName: b.passengerName, passengerEmail: b.passengerEmail,
    pickupAddress: b.pickupAddress, dropoffAddress: b.dropoffAddress,
    pickupAt: b.pickupAt.toISOString(), vehicleClass: b.vehicleClass ?? "standard",
    passengers: b.passengers ?? 1, priceQuoted: Number(b.priceQuoted),
    trackingToken: b.trackingToken ?? null, hasAccount: b.userId != null,
    googleReviewUrl: b.userId == null ? await getGoogleReviewUrl() : null,
  }, b.tipAmount == null ? null : Number(b.tipAmount), Number(b.extraCharge) || null);
  if (b.userId) await maybeRewardReferrerForCompletedRide(b.userId);
}
