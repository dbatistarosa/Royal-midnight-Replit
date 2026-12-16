import { bearerSessionToken } from "./bearer.js";

const UNSAFE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

type HeaderValue = string | string[] | undefined;

function firstHeaderValue(value: HeaderValue): string | null {
  const result = (Array.isArray(value) ? value[0] : value)?.trim();
  return result ? result : null;
}

function originFromReferer(value: string | null): string | null {
  if (!value) return null;
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

function normalizeOrigin(value: string | null): string | null {
  if (!value || value === "null") return null;
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

export function isTrustedCookieMutationOrigin(input: {
  method: string;
  sessionCookie?: string | null;
  origin?: HeaderValue;
  referer?: HeaderValue;
  allowedOrigins: ReadonlySet<string>;
  isAllowedPreviewOrigin?: (origin: string) => boolean;
  authorization?: HeaderValue;
}): boolean {
  if (!UNSAFE_METHODS.has(input.method.toUpperCase()) || !input.sessionCookie) {
    return true;
  }

  // An explicit bearer token is not an ambient credential: a cross-site page
  // cannot attach an Authorization header without passing a CORS preflight,
  // which the origin allowlist refuses. The React Native driver app sends
  // Authorization but no Origin, and its native HTTP stack also replays the
  // rm_session cookie it received at login — without this, every driver
  // mutation (accept ride, status, location) failed with 403. readSessionToken
  // prefers the bearer header, so the cookie is ignored on these requests.
  // Same test readSessionToken uses, so a request it authenticates by cookie
  // (e.g. one carrying "Bearer null") still gets the Origin check below.
  if (bearerSessionToken(input.authorization)) {
    return true;
  }

  const rawOrigin = firstHeaderValue(input.origin);
  // If the browser supplied Origin, do not fall back to Referer: an invalid or
  // null Origin must fail closed rather than be bypassed by another header.
  const requestOrigin = rawOrigin
    ? normalizeOrigin(rawOrigin)
    : originFromReferer(firstHeaderValue(input.referer));
  if (!requestOrigin) return false;

  return (
    input.allowedOrigins.has(requestOrigin) ||
    Boolean(input.isAllowedPreviewOrigin?.(requestOrigin))
  );
}
