-- N-1 (re-audit): OTP login must only trust phone numbers proven by an OTP.
-- A phone typed into a profile or a registration form is unverified, so it can
-- neither grant OTP access to that account nor block another account's login.
ALTER TABLE public."users" ADD COLUMN IF NOT EXISTS "phone_verified_at" timestamp with time zone;
-- Accounts created by OTP login were verified by the code that created them.
UPDATE public."users"
SET phone_verified_at = created_at
WHERE phone_verified_at IS NULL
  AND phone IS NOT NULL
  AND email LIKE '%@royalmidnight.temp';
