import { Router, type IRouter } from "express";
import { formatZodError } from "../lib/zodError.js";
import { eq, and, sql } from "drizzle-orm";
import { db, reviewsTable, bookingsTable, driversTable } from "@workspace/db";
import { requireAuth } from "../middleware/auth.js";
import {
  ListReviewsQueryParams,
  CreateReviewBody,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/reviews", async (req, res): Promise<void> => {
  const parsed = ListReviewsQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }

  const conditions = [];
  if (parsed.data.driverId != null) conditions.push(eq(reviewsTable.driverId, parsed.data.driverId));
  if (parsed.data.bookingId != null) conditions.push(eq(reviewsTable.bookingId, parsed.data.bookingId));

  // This endpoint is public. Returning whole rows meant userId and bookingId
  // came with every review, which is enough to correlate which passenger rode
  // with which chauffeur and when. Only the fields a rating list actually
  // renders leave the server.
  const reviews = await db
    .select({
      id: reviewsTable.id,
      driverId: reviewsTable.driverId,
      rating: reviewsTable.rating,
      comment: reviewsTable.comment,
      createdAt: reviewsTable.createdAt,
    })
    .from(reviewsTable)
    .where(conditions.length > 0 ? and(...conditions) : undefined);

  res.json(reviews.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })));
});

router.post("/reviews", requireAuth, async (req, res): Promise<void> => {
  const parsed = CreateReviewBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }

  // Verify the booking belongs to the caller and is completed
  const [booking] = await db.select().from(bookingsTable).where(eq(bookingsTable.id, parsed.data.bookingId));
  if (!booking) {
    res.status(404).json({ error: "Booking not found" });
    return;
  }
  if (req.currentUser!.role !== "admin" && booking.userId !== req.currentUser!.userId) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  if (booking.status !== "completed") {
    res.status(400).json({ error: "Reviews can only be submitted for completed rides" });
    return;
  }

  // CN-005: the driver comes from the booking, never the body; the rating is a
  // 1-5 integer; and a booking gets one review (the unique index on
  // reviews.booking_id backs this up against concurrent submissions).
  if (!booking.driverId) {
    res.status(400).json({ error: "This ride has no chauffeur to review" });
    return;
  }
  const rating = parsed.data.rating;
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    res.status(400).json({ error: "rating must be a whole number from 1 to 5" });
    return;
  }
  const comment = typeof parsed.data.comment === "string" ? parsed.data.comment.slice(0, 2000) : null;

  const [existing] = await db.select({ id: reviewsTable.id }).from(reviewsTable).where(eq(reviewsTable.bookingId, booking.id));
  if (existing) {
    res.status(409).json({ error: "This ride has already been reviewed" });
    return;
  }

  const [review] = await db
    .insert(reviewsTable)
    .values({ bookingId: booking.id, driverId: booking.driverId, userId: req.currentUser!.userId, rating, comment })
    .onConflictDoNothing()
    .returning();
  if (!review) {
    res.status(409).json({ error: "This ride has already been reviewed" });
    return;
  }

  // Recalculate avg rating for the driver and update the drivers table
  if (booking.driverId) {
    const [agg] = await db
      .select({
        avgRating: sql<number>`coalesce(avg(rating::numeric), 0)::float`,
        totalCount: sql<number>`count(*)::int`,
      })
      .from(reviewsTable)
      .where(eq(reviewsTable.driverId, booking.driverId));

    await db
      .update(driversTable)
      .set({
        // `rating` is numeric(3,2) — drizzle represents that as a string to
        // preserve precision, so a raw JS number here is a type (and, on the
        // next precision-sensitive column, a real) bug.
        rating: agg ? String(Math.round(agg.avgRating * 10) / 10) : null,
      })
      .where(eq(driversTable.id, booking.driverId));
  }


  res.status(201).json({ ...review, createdAt: review.createdAt.toISOString() });
});

export default router;
