-- Third audit, CN-004: referral welcome credits could be farmed.
--
-- A welcome promo code was minted for every sign-up that carried a referral
-- code, before any verification, and the code could be redeemed by anyone.
-- Codes are now bound to the account they were issued to, and the welcome
-- credit is issued once, after the referee verifies their email.

ALTER TABLE public.promo_codes
  ADD COLUMN IF NOT EXISTS owner_user_id integer;

CREATE INDEX IF NOT EXISTS promo_codes_owner_user_id_idx
  ON public.promo_codes (owner_user_id) WHERE owner_user_id IS NOT NULL;

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS referral_welcome_issued_at timestamptz;

-- Referees who already received a welcome code under the old flow must not get
-- a second one when they verify. Their existing codes are left untouched:
-- nothing records whose they were, and revoking a credit a real customer was
-- emailed would be worse than the bounded loss of leaving it.
UPDATE public.users
   SET referral_welcome_issued_at = created_at
 WHERE referred_by_user_id IS NOT NULL
   AND referral_welcome_issued_at IS NULL;
