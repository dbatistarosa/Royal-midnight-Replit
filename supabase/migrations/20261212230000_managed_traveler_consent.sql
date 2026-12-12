-- CN-001: an executive-assistant link used to be created by the assistant alone,
-- so anyone who knew an email could book "on behalf of" that account. A link
-- is now a request the traveler must accept before POST /bookings honours it.
-- Links that already exist predate consent and are kept as accepted so current
-- assistants are not cut off; new links start as pending.
ALTER TABLE public."managed_travelers" ADD COLUMN IF NOT EXISTS "status" text NOT NULL DEFAULT 'accepted';
ALTER TABLE public."managed_travelers" ALTER COLUMN "status" SET DEFAULT 'pending';
ALTER TABLE public."managed_travelers" ADD COLUMN IF NOT EXISTS "accepted_at" timestamp with time zone;
DO $consent$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'managed_travelers_status_check') THEN
    ALTER TABLE public."managed_travelers"
      ADD CONSTRAINT "managed_travelers_status_check" CHECK (status IN ('pending', 'accepted'));
  END IF;
END $consent$;
