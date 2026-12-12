-- CN-005: POST /reviews trusted the client's driverId and rating and allowed
-- any number of reviews per booking. Enforce the invariants in the database too.
-- 1. One review per booking: keep the earliest, drop later duplicates.
DELETE FROM public."reviews" r
USING public."reviews" earlier
WHERE r.booking_id = earlier.booking_id
  AND (earlier.created_at, earlier.id) < (r.created_at, r.id);
CREATE UNIQUE INDEX IF NOT EXISTS "reviews_booking_id_unique" ON public."reviews" (booking_id);
-- 2. A review's driver is the booking's driver.
UPDATE public."reviews" r SET driver_id = b.driver_id
FROM public."bookings" b
WHERE b.id = r.booking_id AND b.driver_id IS NOT NULL AND r.driver_id <> b.driver_id;
-- 3. Ratings are 1-5 stars. Out-of-range rows are clamped so the check holds.
UPDATE public."reviews" SET rating = LEAST(5, GREATEST(1, rating)) WHERE rating NOT BETWEEN 1 AND 5;
DO $reviews$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reviews_rating_range') THEN
    ALTER TABLE public."reviews" ADD CONSTRAINT "reviews_rating_range" CHECK (rating BETWEEN 1 AND 5);
  END IF;
END $reviews$;
-- 4. Driver averages may have been skewed by the rows above; recompute them.
UPDATE public."drivers" d SET rating = agg.avg_rating
FROM (SELECT driver_id, round(avg(rating)::numeric, 1) AS avg_rating FROM public."reviews" GROUP BY driver_id) agg
WHERE agg.driver_id = d.id;
