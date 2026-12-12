-- CN-001: an executive-assistant link used to be created by the assistant alone,
-- so anyone who knew an email could book "on behalf of" that account. A link
-- is now a request the traveler must accept before POST /bookings honours it.
-- Existing links predate consent, so any of them may have been created by
-- abuse. Only links between two members of the same corporate account (the
-- legitimate executive-assistant case) stay accepted; every other existing
-- link becomes pending and the traveler must approve it again.
ALTER TABLE public."managed_travelers" ADD COLUMN IF NOT EXISTS "status" text NOT NULL DEFAULT 'pending';
UPDATE public."managed_travelers" mt
SET status = 'accepted'
FROM public."users" ea, public."users" tr
WHERE ea.id = mt.ea_user_id AND tr.id = mt.traveler_id
  AND ea.corporate_account_id IS NOT NULL
  AND ea.corporate_account_id = tr.corporate_account_id;
ALTER TABLE public."managed_travelers" ADD COLUMN IF NOT EXISTS "accepted_at" timestamp with time zone;
DO $consent$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'managed_travelers_status_check') THEN
    ALTER TABLE public."managed_travelers"
      ADD CONSTRAINT "managed_travelers_status_check" CHECK (status IN ('pending', 'accepted'));
  END IF;
END $consent$;
