-- CN-007: signed upload URLs carry no content-type or size constraint, so the
-- API's allowlist only checked what the client *claimed* it would upload.
-- Enforce the same limits in Supabase Storage itself, which rejects the PUT.
-- Values mirror routes/storage.ts (DOCUMENT_UPLOAD_TYPES / MAX_DOCUMENT_UPLOAD_BYTES
-- and PUBLIC_UPLOAD_TYPES / MAX_PUBLIC_UPLOAD_BYTES); change both together.
DO $buckets$ BEGIN
  IF to_regclass('storage.buckets') IS NOT NULL THEN
    UPDATE storage.buckets
      SET file_size_limit = 10485760,
          allowed_mime_types = ARRAY['image/png','image/jpeg','image/gif','image/webp','image/avif','application/pdf']
      WHERE id = 'object-storage';
    UPDATE storage.buckets
      SET file_size_limit = 8388608,
          allowed_mime_types = ARRAY['image/png','image/jpeg','image/gif','image/webp','image/avif']
      WHERE id = 'object-storage-public';
  END IF;
END $buckets$;
