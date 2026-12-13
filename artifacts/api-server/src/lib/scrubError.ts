import pino from "pino";

/**
 * Keeps query parameters out of logs and Sentry (third audit, CN-005).
 *
 * drizzle-orm's DrizzleQueryError builds its message as
 * `Failed query: <sql>\nparams: <values>`, and those values are whatever the
 * query was bound with: emails, phone numbers, password and token hashes,
 * encrypted bank fields. Every sink that prints an error message — the global
 * handler, pino's err serializer, Sentry — runs it through here first. The SQL
 * text is kept (it is code, and what makes the error debuggable); the values
 * are not.
 */
const PARAMS_MARKER = /\n?\s*params:[\s\S]*$/;

export function scrubErrorText(text: string): string {
  return text.replace(PARAMS_MARKER, "\nparams: [redacted]");
}

/** pino `err` serializer: the standard one, minus bound parameters. */
export function scrubbedErrSerializer(err: unknown): unknown {
  if (!(err instanceof Error)) return err;
  const out = pino.stdSerializers.err(err) as unknown as Record<string, unknown>;
  if (typeof out["message"] === "string") out["message"] = scrubErrorText(out["message"]);
  if (typeof out["stack"] === "string") out["stack"] = scrubErrorText(out["stack"]);
  delete out["params"];
  const cause = out["cause"] as Record<string, unknown> | undefined;
  if (cause && typeof cause === "object" && typeof cause["message"] === "string") {
    cause["message"] = scrubErrorText(cause["message"]);
  }
  return out;
}

/** Path segments that are bearer capabilities and must not be logged. */
export function scrubLoggedPath(path: string): string {
  return path.replace(/(\/bookings\/track\/)[^/]+/, "$1[redacted]");
}
