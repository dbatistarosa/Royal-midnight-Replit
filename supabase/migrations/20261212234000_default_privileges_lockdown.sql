-- CN-012: only TABLES had their default privileges revoked, and only in the
-- Drizzle chain. Functions created later in public would be EXECUTE-able by
-- anon through PostgREST (/rest/v1/rpc/<fn>), and sequences kept their grants.
-- Only the API server (service role / direct connection) talks to Postgres.
DO $lockdown$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
     AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon, authenticated;
    REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
    REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC, anon, authenticated;
    -- PUBLIC's EXECUTE on new functions is a *global* default; a schema-scoped
    -- REVOKE cannot remove it. Revoke it globally for the migrating role.
    ALTER DEFAULT PRIVILEGES REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
  END IF;
  -- Objects Supabase itself creates in public are owned by supabase_admin.
  -- The migration role may not be allowed to alter that role's defaults;
  -- per-function REVOKEs in each migration remain the backstop then.
  BEGIN
    ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
    ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public REVOKE ALL ON TABLES, SEQUENCES FROM anon, authenticated;
    ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM anon, authenticated;
  EXCEPTION WHEN insufficient_privilege OR undefined_object THEN
    RAISE NOTICE 'default privileges for supabase_admin left unchanged: %', SQLERRM;
  END;
END $lockdown$;
