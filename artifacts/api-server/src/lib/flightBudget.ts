/**
 * Spending rules for the flight status provider. Aviationstack's free plan
 * allows 100 calls a month, and nothing else stops a busy admin screen from
 * spending them in an afternoon, so every lookup goes through here:
 *
 * - Only near the ride: from 12 hours before pickup to 3 hours after. Earlier
 *   than that the provider returns whatever flight has that number today,
 *   which is the wrong day.
 * - Reuse the last answer: 30 minutes when pickup is within 3 hours,
 *   otherwise 3 hours. A "not found" answer is reused the same way.
 * - At most 6 calls per flight and date, and at most 90 calls a calendar
 *   month (10 kept spare). Past a limit the last answer is shown, marked old.
 *
 * Worst case that is 15 airport rides a month tracked in full.
 */

import { db, flightLookupsTable } from "@workspace/db";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { getFlightStatus, isFlightStatusConfigured, type FlightStatus } from "./flightStatus.js";

export const FLIGHT_LIMITS = {
  windowBeforeMs: 12 * 60 * 60 * 1000,
  windowAfterMs: 3 * 60 * 60 * 1000,
  nearMs: 3 * 60 * 60 * 1000,
  nearTtlMs: 30 * 60 * 1000,
  farTtlMs: 3 * 60 * 60 * 1000,
  perFlight: 6,
  perMonth: 90,
  /** How far the provider's schedule may sit from our pickup time and still be the same trip. */
  dateToleranceMs: 18 * 60 * 60 * 1000,
} as const;

type Latest = { calledAt: Date; payload: FlightStatus | null } | null;

export type LookupPlan =
  | { action: "call" }
  | { action: "cache"; stale: boolean; reason?: SkipReason }
  | { action: "skip"; reason: SkipReason };

export type SkipReason = "outside_window" | "flight_limit" | "monthly_limit";

/** Decide whether a view may spend a provider call. Pure, for testing. */
export function planFlightLookup(input: {
  now: Date;
  pickupAt: Date;
  latest: Latest;
  callsForFlight: number;
  callsThisMonth: number;
}): LookupPlan {
  const { now, pickupAt, latest } = input;
  const untilPickup = pickupAt.getTime() - now.getTime();
  const near = Math.abs(untilPickup) <= FLIGHT_LIMITS.nearMs;
  const ttl = near ? FLIGHT_LIMITS.nearTtlMs : FLIGHT_LIMITS.farTtlMs;

  if (latest && now.getTime() - latest.calledAt.getTime() < ttl) {
    return { action: "cache", stale: false };
  }

  const inWindow = untilPickup <= FLIGHT_LIMITS.windowBeforeMs && -untilPickup <= FLIGHT_LIMITS.windowAfterMs;
  let blocked: SkipReason | null = null;
  if (!inWindow) blocked = "outside_window";
  else if (input.callsForFlight >= FLIGHT_LIMITS.perFlight) blocked = "flight_limit";
  else if (input.callsThisMonth >= FLIGHT_LIMITS.perMonth) blocked = "monthly_limit";

  if (!blocked) return { action: "call" };
  return latest ? { action: "cache", stale: true, reason: blocked } : { action: "skip", reason: blocked };
}

/** True when the provider's flight is the one around our pickup, not another day's. */
export function matchesPickupDate(status: FlightStatus, pickupAt: Date): boolean {
  const times = [status.arrival.scheduled, status.departure.scheduled].filter((t): t is string => !!t);
  if (times.length === 0) return true;
  return times.some((t) => {
    const ms = Date.parse(t);
    return Number.isFinite(ms) && Math.abs(ms - pickupAt.getTime()) <= FLIGHT_LIMITS.dateToleranceMs;
  });
}

export function flightKey(flightNumber: string, pickupAt: Date): string {
  return `${flightNumber.replace(/\s+/g, "").toUpperCase()}|${pickupAt.toISOString().slice(0, 10)}`;
}

export type FlightLookupResult =
  | { available: true; status: FlightStatus; fetchedAt: string; stale: boolean; note?: SkipReason }
  | { available: false; reason: "not_configured" | "not_found" | "unavailable" | SkipReason; fetchedAt?: string };

/**
 * Flight status for a booking, spending a provider call only when the rules
 * above allow it. Any database error fails closed: no call is made, so a
 * broken cache can never drain the plan.
 */
export async function lookupFlightForBooking(flightNumber: string, pickupAt: Date, now = new Date()): Promise<FlightLookupResult> {
  if (!isFlightStatusConfigured()) return { available: false, reason: "not_configured" };
  const key = flightKey(flightNumber, pickupAt);

  let latest: Latest;
  let callsForFlight: number;
  let callsThisMonth: number;
  try {
    const [row] = await db
      .select({ calledAt: flightLookupsTable.calledAt, payload: flightLookupsTable.payload })
      .from(flightLookupsTable)
      .where(eq(flightLookupsTable.flightKey, key))
      .orderBy(desc(flightLookupsTable.calledAt))
      .limit(1);
    latest = row ? { calledAt: row.calledAt, payload: (row.payload as FlightStatus | null) ?? null } : null;

    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const [counts] = await db
      .select({
        month: sql<number>`count(*)::int`,
        flight: sql<number>`count(*) filter (where ${flightLookupsTable.flightKey} = ${key})::int`,
      })
      .from(flightLookupsTable)
      .where(gte(flightLookupsTable.calledAt, monthStart));
    callsThisMonth = counts?.month ?? 0;
    callsForFlight = counts?.flight ?? 0;
  } catch (err) {
    console.error("[flightBudget] cache read failed, not calling provider:", (err as Error)?.message);
    return { available: false, reason: "unavailable" };
  }

  const plan = planFlightLookup({ now, pickupAt, latest, callsForFlight, callsThisMonth });

  if (plan.action === "skip") return { available: false, reason: plan.reason };
  if (plan.action === "cache") {
    const fetchedAt = latest!.calledAt.toISOString();
    if (!latest!.payload) return { available: false, reason: "not_found", fetchedAt };
    return { available: true, status: latest!.payload, fetchedAt, stale: plan.stale, ...(plan.reason ? { note: plan.reason } : {}) };
  }

  // Record the call before making it, so concurrent views and failures still count against the limits.
  let rowId: number;
  try {
    const [inserted] = await db.insert(flightLookupsTable).values({ flightKey: key, payload: null }).returning({ id: flightLookupsTable.id });
    rowId = inserted!.id;
  } catch (err) {
    console.error("[flightBudget] meter write failed, not calling provider:", (err as Error)?.message);
    return { available: false, reason: "unavailable" };
  }

  const fetched = await getFlightStatus(flightNumber);
  const status = fetched && matchesPickupDate(fetched, pickupAt) ? fetched : null;
  const calledAt = new Date();
  try {
    await db
      .update(flightLookupsTable)
      .set({ payload: status, calledAt })
      .where(and(eq(flightLookupsTable.id, rowId)));
  } catch (err) {
    console.error("[flightBudget] cache write failed:", (err as Error)?.message);
  }

  if (!status) return { available: false, reason: "not_found", fetchedAt: calledAt.toISOString() };
  return { available: true, status, fetchedAt: calledAt.toISOString(), stale: false };
}
