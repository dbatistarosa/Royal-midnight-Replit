/**
 * Which of a chauffeur's compliance documents are expired or about to expire.
 *
 * Pure on purpose: the daily compliance job and its tests both use it, and it
 * reads only the expiry dates stored on the driver row. Those dates are the
 * source of truth: approving a renewed document in the admin compliance tab
 * writes its new expiry onto the driver, and the same dates decide when a hold
 * is lifted.
 */

export const COMPLIANCE_DOCS = [
  { label: "Driver License", field: "licenseExpiry" },
  { label: "Vehicle Registration", field: "regExpiry" },
  { label: "Insurance", field: "insuranceExpiry" },
] as const;

/** A document this many days or fewer from expiry gets a renewal reminder. */
export const COMPLIANCE_WARNING_DAYS = 30;

/** What a chauffeur on hold is told, wherever the hold is shown. */
export const COMPLIANCE_HOLD_MESSAGE_ES =
  "No puedes aceptar viajes porque tienes documentos pendientes por subir.";
export const COMPLIANCE_HOLD_MESSAGE_EN =
  "You can't accept rides because you have documents pending upload.";

/**
 * Bookings a compliance hold must leave with their driver. A hold normally
 * returns the held driver's upcoming rides to the dispatch pool. Booking 25 is
 * the owner's own test ride (he is its driver), kept assigned on his word on
 * 2026-12-05 so he can watch its reminders arrive. Remove 25 from this set
 * once that test is over; an empty set restores the plain rule.
 */
export const COMPLIANCE_HOLD_KEEP_BOOKING_IDS: ReadonlySet<number> = new Set([25]);

export type ComplianceExpiries = {
  licenseExpiry?: string | null;
  regExpiry?: string | null;
  insuranceExpiry?: string | null;
};

export type DocumentState = {
  label: (typeof COMPLIANCE_DOCS)[number]["label"];
  expiry: string;
  /** Whole days from today to the expiry date; 0 or less means expired. */
  daysRemaining: number;
  state: "expired" | "expiring" | "ok";
};

const DAY_MS = 24 * 60 * 60 * 1000;

function parseDay(day: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(day.trim());
  if (!m) return null;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

/**
 * today is a YYYY-MM-DD string. A document expiring today counts as expired,
 * the same rule the admin approval route uses to lift a hold (valid only when
 * expiry > today). A missing or unreadable date is skipped, as before.
 */
export function evaluateCompliance(driver: ComplianceExpiries, today: string): DocumentState[] {
  const todayMs = parseDay(today);
  if (todayMs === null) throw new Error(`Invalid today: ${today}`);
  const out: DocumentState[] = [];
  for (const { label, field } of COMPLIANCE_DOCS) {
    const expiry = driver[field];
    if (!expiry) continue;
    const expiryMs = parseDay(expiry);
    if (expiryMs === null) continue;
    const daysRemaining = Math.round((expiryMs - todayMs) / DAY_MS);
    const state =
      daysRemaining <= 0 ? "expired" : daysRemaining <= COMPLIANCE_WARNING_DAYS ? "expiring" : "ok";
    out.push({ label, expiry: expiry.slice(0, 10), daysRemaining, state });
  }
  return out;
}
