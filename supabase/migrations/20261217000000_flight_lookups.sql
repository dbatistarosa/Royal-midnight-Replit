-- Cache and monthly meter for flight status calls (see lib/db/src/schema/flight-lookups.ts).
CREATE TABLE IF NOT EXISTS public.flight_lookups (
  id serial PRIMARY KEY,
  flight_key text NOT NULL,
  payload jsonb,
  called_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS flight_lookups_key_idx ON public.flight_lookups (flight_key, called_at);
CREATE INDEX IF NOT EXISTS flight_lookups_called_idx ON public.flight_lookups (called_at);
ALTER TABLE public.flight_lookups ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.flight_lookups FROM anon, authenticated;
