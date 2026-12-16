import { pgTable, serial, text, jsonb, timestamp, index } from "drizzle-orm/pg-core";

/**
 * flight_lookups — one row per paid call to the flight status provider
 * (Aviationstack, free plan: 100 calls a month).
 *
 * It is both the cache and the meter: the newest row for a flight and date
 * answers repeat views without a new call, and counting this month's rows
 * stops lookups before the plan runs out (see api-server lib/flightStatus.ts).
 * `payload` is null when the provider had no matching flight, so a miss is
 * cached too instead of being retried on every view.
 */
export const flightLookupsTable = pgTable(
  "flight_lookups",
  {
    id: serial("id").primaryKey(),
    flightKey: text("flight_key").notNull(),
    payload: jsonb("payload"),
    calledAt: timestamp("called_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("flight_lookups_key_idx").on(t.flightKey, t.calledAt),
    index("flight_lookups_called_idx").on(t.calledAt),
  ],
);

export type FlightLookup = typeof flightLookupsTable.$inferSelect;
