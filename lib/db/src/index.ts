import { drizzle } from "drizzle-orm/node-postgres";
import tls from "node:tls";
import pg from "pg";
import * as schema from "./schema";
import { SUPABASE_ROOT_CA_2021 } from "./supabaseCa";

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

// CN-010 — verify the database server's TLS certificate.
//
// This connection carries password hashes, session tokens, encrypted PII and
// payment metadata. It used to open with rejectUnauthorized:false, which means
// anyone able to sit on the network path or poison DNS for the Supabase host
// could read and rewrite all of it.
//
// Supabase signs with its own CA for direct connections, so the trust store is
// the Node defaults PLUS that CA when supplied. Concatenating rather than
// replacing matters: passing `ca` alone drops every public root, which breaks
// the Supavisor pooler if it ever presents a publicly-trusted certificate.
// Either shape verifies successfully with this configuration.
//
// SUPABASE_CA_CERT holds the PEM from Supabase → Settings → Database → SSL
// Configuration. Dashboard env vars mangle real newlines, so \n escapes are
// accepted too.
const IS_PRODUCTION = process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production";

/**
 * Third audit CN-020: in production DB_TLS_INSECURE only works together with
 * DB_TLS_INSECURE_UNTIL, an ISO date at most 7 days ahead. An outage fix that
 * disables certificate checks can then not be left on by accident; the
 * permanent fix is SUPABASE_CA_CERT below.
 */
function insecureTlsAllowed(): boolean {
  if (process.env.DB_TLS_INSECURE !== "1") return false;
  if (!IS_PRODUCTION) return true;
  const until = Date.parse(process.env.DB_TLS_INSECURE_UNTIL ?? "");
  const maxAhead = Date.now() + 7 * 24 * 60 * 60 * 1000;
  if (Number.isFinite(until) && until > Date.now() && until <= maxAhead) return true;
  console.error(
    "[db] DB_TLS_INSECURE=1 ignored in production: set DB_TLS_INSECURE_UNTIL to an ISO date within 7 days, or fix the CA with SUPABASE_CA_CERT.",
  );
  return false;
}

function buildSsl(): { rejectUnauthorized: boolean; ca?: string[] } | undefined {
  if (!process.env.DATABASE_URL?.includes("supabase")) {
    if (IS_PRODUCTION && !/[?&]sslmode=(verify-full|verify-ca|require)\b/.test(process.env.DATABASE_URL ?? "")) {
      console.error("[db] Non-Supabase DATABASE_URL in production without sslmode=verify-full; the connection may not be encrypted.");
    }
    return undefined;
  }

  // DB_TLS_INSECURE=1 is the escape hatch. If Supabase ever rotates its root and
  // connections start failing with SELF_SIGNED_CERT_IN_CHAIN, setting this in
  // Vercel restores service in one redeploy without a code change. It is not the
  // default, because the default silently unverified is how this started.
  if (insecureTlsAllowed()) {
    console.warn("[db] DB_TLS_INSECURE=1 — TLS certificate verification is DISABLED (CN-010).");
    return { rejectUnauthorized: false };
  }

  // An override always wins, so a rotated certificate can be fixed from the
  // dashboard. Dashboard env vars mangle real newlines, so \n escapes are fine.
  const override = process.env.SUPABASE_CA_CERT?.trim();
  const ca = override ? override.replace(/\\n/g, "\n") : SUPABASE_ROOT_CA_2021;

  // Concatenate rather than replace: passing `ca` alone drops every public root,
  // which would break the pooler if it presents a publicly-trusted certificate.
  // With both, verification succeeds whichever way the host is signed.
  return { rejectUnauthorized: true, ca: [ca, ...tls.rootCertificates] };
}

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: buildSsl(),
});
export const db = drizzle(pool, { schema });

export * from "./schema";
