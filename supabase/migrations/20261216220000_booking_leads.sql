-- Contact details left on /book before payment (see lib/db/src/schema/booking-leads.ts).
CREATE TABLE IF NOT EXISTS public.booking_leads (
  id serial PRIMARY KEY,
  lead_key text NOT NULL UNIQUE,
  name text NOT NULL,
  email text NOT NULL,
  phone text NOT NULL,
  phone_country text,
  user_id integer,
  pickup_address text,
  dropoff_address text,
  pickup_at timestamptz,
  vehicle_class text,
  passengers integer,
  luggage integer,
  charter_mode text,
  quoted_total numeric(10,2),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS booking_leads_email_idx ON public.booking_leads (email);
CREATE INDEX IF NOT EXISTS booking_leads_created_idx ON public.booking_leads (created_at);
ALTER TABLE public.booking_leads ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.booking_leads FROM anon, authenticated;

-- Leads with no paid booking under the same email since the lead was taken.
-- A booking still at awaiting_payment means they reached Stripe and stopped,
-- so it counts as abandoned too. Open this view in Supabase to follow up.
CREATE OR REPLACE VIEW public.abandoned_booking_leads WITH (security_invoker = true) AS
SELECT l.*
FROM public.booking_leads l
WHERE NOT EXISTS (
  SELECT 1 FROM public.bookings b
  WHERE lower(b.passenger_email) = lower(l.email)
    AND b.created_at >= l.created_at - interval '1 hour'
    AND b.status <> 'awaiting_payment'
)
ORDER BY l.updated_at DESC;
REVOKE ALL ON public.abandoned_booking_leads FROM anon, authenticated;
