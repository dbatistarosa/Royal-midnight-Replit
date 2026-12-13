-- Third audit info #3: driver compliance documents and other private uploads
-- live in `object-storage`. Its privacy was dashboard state only; no migration
-- asserted it. The API only ever hands out signed URLs for this bucket, so a
-- public flag would add nothing but a way around them.
DO $private_bucket$ BEGIN
  IF to_regclass('storage.buckets') IS NOT NULL THEN
    UPDATE storage.buckets SET public = false WHERE id = 'object-storage' AND public IS DISTINCT FROM false;
  END IF;
END $private_bucket$;
