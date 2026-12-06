/**
 * The session token carried in an `Authorization: Bearer …` header, or null.
 *
 * Session tokens are always 64 hex characters (32 random bytes, see
 * lib/session.ts). Anything else in the header is not a session token. The
 * case that mattered: many admin screens built the header as
 * `Bearer ${token}` while the web app keeps `token` null (its session lives in
 * the HttpOnly cookie), so the browser sent `Authorization: Bearer null`.
 * Because the bearer header wins over the cookie, every such call was answered
 * 401 "invalid or expired session" and the screen showed an empty list: no
 * drivers, no documents to approve, while the user was signed in.
 *
 * Treating a malformed value as "no bearer token" lets the cookie authenticate,
 * and the CSRF guard uses this same helper, so a request authenticated by its
 * cookie always gets the cookie's Origin check.
 */
export function bearerSessionToken(header: string | string[] | undefined | null): string | null {
  const value = (Array.isArray(header) ? header[0] : header)?.trim();
  if (!value || !value.startsWith("Bearer ")) return null;
  const token = value.slice(7).trim();
  return /^[0-9a-f]{64}$/i.test(token) ? token : null;
}
