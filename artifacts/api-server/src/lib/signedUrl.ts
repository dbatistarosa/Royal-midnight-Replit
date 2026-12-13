import crypto from "crypto";

/**
 * Short-lived signed URLs for private object downloads.
 *
 * Private objects (driver licences, insurance, vehicle registrations) are shown
 * in the admin UI with plain <img src> and <a href>, and browsers do not attach
 * an Authorization header to those. Requiring a bearer token on the download
 * route would therefore break document review, while leaving the route open
 * means anyone who learns a UUID can read a driver's licence (CN-003).
 *
 * A signature solves both: the caller must hold a valid session to *mint* the
 * URL, but the URL itself then works in an ordinary tag and expires on its own.
 */

const DEFAULT_TTL_SECONDS = 10 * 60;

/** Signing key. Prefers a dedicated SESSION_SECRET; falls back to a value
 *  derived from DATABASE_URL so signing works without extra configuration.
 *  The fallback is high-entropy and already secret, but setting SESSION_SECRET
 *  is preferred so rotating the database password does not invalidate URLs. */
let warnedFallback = false;

function getSigningKey(): Buffer {
  const explicit = process.env.SESSION_SECRET;
  if (explicit && explicit.length >= 16 && !explicit.startsWith("change-me")) {
    return Buffer.from(explicit, "utf8");
  }

  // Third audit info #11: in production this key signs driver-document
  // download links and keys the OTP HMAC, so deriving it from DATABASE_URL
  // ties both to the connection string. Loud, once, rather than failing every
  // upload and OTP if SESSION_SECRET was never set.
  if (process.env.NODE_ENV === "production" && !warnedFallback) {
    warnedFallback = true;
    console.error("[security] SESSION_SECRET is missing or weak in production; signing keys fall back to DATABASE_URL. Set a 32+ byte SESSION_SECRET.");
  }
  const fallbackMaterial = process.env.DATABASE_URL;
  if (!fallbackMaterial) {
    throw new Error("Cannot sign object URLs: set SESSION_SECRET (or DATABASE_URL)");
  }
  // Domain-separated so this derived key can never collide with any other use
  // of the same material.
  return crypto.createHash("sha256").update(`rm:object-url:${fallbackMaterial}`).digest();
}

/** A server-only key for `purpose`, derived from the signing key so each use is
 *  domain-separated. Used to HMAC values that must not be reversible from a
 *  database read alone (e.g. OTP codes, CN-020). */
export function deriveServerKey(purpose: string): Buffer {
  return crypto.createHmac("sha256", getSigningKey()).update(`rm:derive:${purpose}`).digest();
}

function computeSignature(objectPath: string, exp: number): string {
  return crypto
    .createHmac("sha256", getSigningKey())
    .update(`${objectPath}:${exp}`)
    .digest("hex");
}

export interface SignedObjectUrl {
  exp: number;
  sig: string;
}

/** Mint a signature for an object path, valid for `ttlSeconds`. */
export function signObjectPath(objectPath: string, ttlSeconds: number = DEFAULT_TTL_SECONDS): SignedObjectUrl {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  return { exp, sig: computeSignature(objectPath, exp) };
}

/**
 * Mint a ready-to-use download path for an object the caller has already been
 * authorised to see.
 *
 * Used where the *server* is the one that knows the caller may look — a
 * passenger seeing their assigned driver's photo, for instance. That passenger
 * does not own the object, so they cannot mint the URL themselves through
 * POST /storage/sign, and they must not be able to: the same route would then
 * hand out any driver's licence. Returns a path relative to the API base.
 */
export function signedObjectDownloadPath(
  rawObjectPath: string | null | undefined,
  ttlSeconds: number = DEFAULT_TTL_SECONDS,
): string | null {
  if (typeof rawObjectPath !== "string" || !rawObjectPath.trim()) return null;
  // Driver-supplied values reach these columns, so only keys inside our own
  // private bucket are ever signed — never an absolute URL to another host.
  if (/^https?:/i.test(rawObjectPath)) return null;
  const key = rawObjectPath.replace(/^\/?objects\//, "").replace(/^\/+/, "");
  if (!key || key.includes("..")) return null;

  const { exp, sig } = signObjectPath(`/objects/${key}`, ttlSeconds);
  return `/storage/objects/${key}?exp=${exp}&sig=${sig}`;
}

/** Constant-time check of a signature against an object path. */
export function verifyObjectSignature(objectPath: string, rawExp: unknown, rawSig: unknown): boolean {
  if (typeof rawSig !== "string" || !rawSig) return false;

  const exp = Number(rawExp);
  if (!Number.isFinite(exp)) return false;
  if (exp < Math.floor(Date.now() / 1000)) return false;

  const expected = computeSignature(objectPath, exp);
  const provided = Buffer.from(rawSig, "utf8");
  const reference = Buffer.from(expected, "utf8");
  if (provided.length !== reference.length) return false;

  try {
    return crypto.timingSafeEqual(provided, reference);
  } catch {
    return false;
  }
}

/**
 * Registration upload claims (CN-006).
 *
 * POST /storage/registration/uploads/request-url runs before the applicant has
 * an account, so the object it issues has no owner yet. driver-register used
 * to claim *any* unowned path it was handed, which let someone who learned
 * another applicant's path take ownership of that document. The upload route
 * now returns a claim bound to the exact path, and driver-register only claims
 * paths that come with a valid one.
 */
const CLAIM_TTL_SECONDS = 24 * 60 * 60;

export function signRegistrationClaim(objectPath: string): string {
  const exp = Math.floor(Date.now() / 1000) + CLAIM_TTL_SECONDS;
  return `${exp}.${computeSignature(`registration-claim:${objectPath}`, exp)}`;
}

export function verifyRegistrationClaim(objectPath: string, claim: unknown): boolean {
  if (typeof claim !== "string") return false;
  const [rawExp, sig] = claim.split(".");
  const exp = Number(rawExp);
  if (!sig || !Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false;
  const expected = Buffer.from(computeSignature(`registration-claim:${objectPath}`, exp), "utf8");
  const provided = Buffer.from(sig, "utf8");
  if (provided.length !== expected.length) return false;
  return crypto.timingSafeEqual(provided, expected);
}
