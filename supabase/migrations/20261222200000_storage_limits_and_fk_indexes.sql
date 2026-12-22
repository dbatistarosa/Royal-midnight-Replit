-- The API already refuses these before it signs an upload, but the storage
-- service took any file at a signed address. The private bucket also takes
-- application/octet-stream: recent chauffeur documents were stored that way. Undo by setting both columns NULL.
DO $$
BEGIN
  IF to_regclass('storage.buckets') IS NOT NULL THEN
    UPDATE storage.buckets SET file_size_limit = 10485760, allowed_mime_types = ARRAY[
      'image/png','image/jpeg','image/gif','image/webp','image/avif','application/pdf',
      'application/octet-stream']
      WHERE id = 'object-storage';
    UPDATE storage.buckets SET file_size_limit = 8388608, allowed_mime_types = ARRAY[
      'image/png','image/jpeg','image/gif','image/webp','image/avif']
      WHERE id = 'object-storage-public';
  END IF;
END $$;

-- Foreign keys that had no index. Undo with DROP INDEX.
CREATE INDEX IF NOT EXISTS compliance_documents_driver_id_idx ON public.compliance_documents (driver_id);
CREATE INDEX IF NOT EXISTS driver_vehicles_driver_id_idx ON public.driver_vehicles (driver_id);
CREATE INDEX IF NOT EXISTS bookings_selected_vehicle_id_idx ON public.bookings (selected_vehicle_id);
CREATE INDEX IF NOT EXISTS booking_extras_extra_service_id_idx ON public.booking_extras (extra_service_id);
CREATE INDEX IF NOT EXISTS driver_warnings_booking_id_idx ON public.driver_warnings (booking_id);
CREATE INDEX IF NOT EXISTS booking_itinerary_stops_arrived_by_idx ON public.booking_itinerary_stops (arrived_by_driver_id);
CREATE INDEX IF NOT EXISTS booking_itinerary_stops_departed_by_idx ON public.booking_itinerary_stops (departed_by_driver_id);
