-- pg_cron keeps every run forever and four jobs run up to once a minute, so its
-- history had become almost the whole database. Keep seven days.
-- Undo with: SELECT cron.unschedule('cron-history-cleanup');
DO $$
BEGIN
  IF to_regclass('cron.job') IS NOT NULL THEN
    PERFORM cron.schedule('cron-history-cleanup', '17 7 * * *',
      $job$DELETE FROM cron.job_run_details WHERE start_time < now() - interval '7 days'$job$);
  END IF;
END $$;
