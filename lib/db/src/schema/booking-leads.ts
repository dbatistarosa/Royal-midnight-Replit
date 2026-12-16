import { pgTable, serial, integer, text, numeric, timestamp, index } from "drizzle-orm/pg-core";

/**
 * booking_leads — contact details captured on /book before payment.
 *
 * A passenger leaves name, email and phone once they have seen prices and
 * chosen a vehicle. The booking itself is only created when they press Pay,
 * so without this table everyone who stops between "chose a vehicle" and
 * "paid" is lost. The `abandoned_booking_leads` view (see the migration) lists
 * the ones with no matching paid booking, for follow-up by phone or WhatsApp.
 *
 * One row per checkout attempt: `lead_key` is a random id the browser keeps for
 * the session, so going back and changing the vehicle updates the same row
 * instead of creating duplicates.
 *
 * A new table, not new columns on `bookings`: it can ship ahead of its
 * migration without breaking every bookings query (see schema/bookings.ts).
 */
export const bookingLeadsTable = pgTable(
  "booking_leads",
  {
    id: serial("id").primaryKey(),
    leadKey: text("lead_key").notNull().unique(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    /** E.164, e.g. +13055550123 */
    phone: text("phone").notNull(),
    /** ISO 3166-1 alpha-2 country the passenger picked, e.g. "US" */
    phoneCountry: text("phone_country"),
    userId: integer("user_id"),
    pickupAddress: text("pickup_address"),
    dropoffAddress: text("dropoff_address"),
    pickupAt: timestamp("pickup_at", { withTimezone: true }),
    vehicleClass: text("vehicle_class"),
    passengers: integer("passengers"),
    luggage: integer("luggage"),
    charterMode: text("charter_mode"),
    quotedTotal: numeric("quoted_total", { precision: 10, scale: 2 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("booking_leads_email_idx").on(t.email), index("booking_leads_created_idx").on(t.createdAt)],
);

export type BookingLead = typeof bookingLeadsTable.$inferSelect;
