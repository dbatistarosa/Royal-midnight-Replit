import { Router } from "express";
import { z } from "zod/v4";
import { db, bookingLeadsTable } from "@workspace/db";
import { sql } from "drizzle-orm";
import { optionalAuth, requireAdmin } from "../middleware/auth.js";
import { leadLimiter } from "../lib/rateLimit.js";
import { normalizePhone } from "../lib/phone.js";
import { rows as resultRows } from "../lib/durability.js";

/**
 * POST /leads — save the passenger's contact details as soon as they choose a
 * vehicle on /book, before payment. Anonymous on purpose: guest checkout has
 * no account. Upserts on lead_key so one checkout attempt is one row.
 */
const router = Router();

const leadSchema = z.object({
  leadKey: z.string().trim().min(16).max(64),
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(254),
  phone: z.string().trim().min(4).max(32),
  phoneCountry: z.string().trim().length(2).optional(),
  pickupAddress: z.string().trim().max(500).optional(),
  dropoffAddress: z.string().trim().max(500).optional(),
  pickupAt: z.string().datetime({ offset: true }).optional(),
  vehicleClass: z.string().trim().max(50).optional(),
  passengers: z.number().int().min(0).max(60).optional(),
  luggage: z.number().int().min(0).max(60).optional(),
  charterMode: z.string().trim().max(20).optional(),
  quotedTotal: z.number().min(0).max(1_000_000).optional(),
});

router.post("/leads", leadLimiter(), optionalAuth, async (req, res): Promise<void> => {
  const parsed = leadSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid lead details" });
    return;
  }
  const d = parsed.data;
  const phone = normalizePhone(d.phone, d.phoneCountry);
  if (!phone) {
    res.status(400).json({ error: "Invalid phone number" });
    return;
  }

  const values = {
    leadKey: d.leadKey,
    name: d.name,
    email: d.email.toLowerCase(),
    phone,
    phoneCountry: d.phoneCountry?.toUpperCase() ?? null,
    userId: req.currentUser?.userId ?? null,
    pickupAddress: d.pickupAddress ?? null,
    dropoffAddress: d.dropoffAddress ?? null,
    pickupAt: d.pickupAt ? new Date(d.pickupAt) : null,
    vehicleClass: d.vehicleClass ?? null,
    passengers: d.passengers ?? null,
    luggage: d.luggage ?? null,
    charterMode: d.charterMode ?? null,
    quotedTotal: d.quotedTotal != null ? d.quotedTotal.toFixed(2) : null,
  };

  try {
    const { leadKey, ...update } = values;
    const [lead] = await db
      .insert(bookingLeadsTable)
      .values(values)
      .onConflictDoUpdate({ target: bookingLeadsTable.leadKey, set: { ...update, updatedAt: sql`now()` } })
      .returning({ id: bookingLeadsTable.id });
    res.status(201).json({ id: lead.id });
  } catch (err) {
    req.log.error({ err }, "[leads] could not save booking lead");
    res.status(500).json({ error: "Could not save lead" });
  }
});

/**
 * GET /admin/leads — people who left their details on /book and have not
 * booked since (the abandoned_booking_leads view), newest first, so the team
 * can call or message them. `reachedPayment` means they got as far as the
 * payment step (an unpaid awaiting_payment booking exists).
 */
router.get("/admin/leads", requireAdmin, async (_req, res): Promise<void> => {
  const result = await db.execute(sql`
    SELECT l.id, l.name, l.email, l.phone, l.pickup_address, l.dropoff_address,
           l.pickup_at, l.vehicle_class, l.passengers, l.quoted_total,
           l.created_at, l.updated_at,
           EXISTS (
             SELECT 1 FROM bookings b
             WHERE lower(b.passenger_email) = lower(l.email)
               AND b.status = 'awaiting_payment'
               AND b.created_at >= l.created_at - interval '1 hour'
           ) AS reached_payment,
           unpaid.id AS unpaid_booking_id, unpaid.tracking_token AS unpaid_token,
           unpaid.price_quoted AS unpaid_price, unpaid.pickup_at AS unpaid_pickup_at
    FROM abandoned_booking_leads l
    -- The unpaid web-checkout reservation a payment link can finish: still
    -- awaiting payment, no invoice, pickup still ahead.
    LEFT JOIN LATERAL (
      SELECT b.id, b.tracking_token, b.price_quoted, b.pickup_at
      FROM bookings b
      WHERE lower(b.passenger_email) = lower(l.email)
        AND b.status = 'awaiting_payment'
        AND b.checkout_key IS NOT NULL
        AND b.stripe_invoice_id IS NULL
        AND b.tracking_token IS NOT NULL
        AND b.pickup_at > now() + interval '2 hours'
        AND b.created_at >= l.created_at - interval '1 hour'
      ORDER BY b.created_at DESC
      LIMIT 1
    ) unpaid ON true
    ORDER BY l.updated_at DESC
    LIMIT 200
  `);
  const rows = resultRows<Record<string, unknown>>(result);
  const iso = (v: unknown) => (v == null ? null : new Date(v as string).toISOString());
  res.json(
    rows.map((r) => ({
      id: r["id"],
      name: r["name"],
      email: r["email"],
      phone: r["phone"],
      pickupAddress: r["pickup_address"],
      dropoffAddress: r["dropoff_address"],
      pickupAt: iso(r["pickup_at"]),
      vehicleClass: r["vehicle_class"],
      passengers: r["passengers"],
      quotedTotal: r["quoted_total"] != null ? Number(r["quoted_total"]) : null,
      createdAt: iso(r["created_at"]),
      updatedAt: iso(r["updated_at"]),
      reachedPayment: r["reached_payment"] === true,
      // Admin-only: the tracking token is what lets the customer pay from the link.
      unpaidBooking: r["unpaid_booking_id"] == null ? null : {
        id: Number(r["unpaid_booking_id"]),
        payToken: String(r["unpaid_token"]),
        amount: r["unpaid_price"] != null ? Number(r["unpaid_price"]) : null,
        pickupAt: iso(r["unpaid_pickup_at"]),
      },
    })),
  );
});

/**
 * GET /admin/guest-passengers — customers who booked and paid without an
 * account, grouped by email, for Admin → Passengers. Unpaid checkouts
 * (awaiting_payment) are left out: those are leads, not passengers. Emails
 * that now belong to an account are left out too, since that account is
 * already listed.
 */
router.get("/admin/guest-passengers", requireAdmin, async (_req, res): Promise<void> => {
  const result = await db.execute(sql`
    SELECT lower(trim(b.passenger_email)) AS email,
           (array_agg(b.passenger_name ORDER BY b.created_at DESC))[1] AS name,
           (array_agg(b.passenger_phone ORDER BY b.created_at DESC))[1] AS phone,
           count(*)::int AS trips,
           count(*) FILTER (WHERE b.status = 'completed')::int AS completed,
           count(*) FILTER (WHERE b.status = 'cancelled')::int AS cancelled,
           coalesce(sum(b.price_quoted::numeric) FILTER (WHERE b.status <> 'cancelled'), 0)::float8 AS total_spent,
           min(b.created_at) AS first_booked_at,
           max(b.pickup_at) AS last_pickup_at
    FROM bookings b
    WHERE b.user_id IS NULL
      AND b.status <> 'awaiting_payment'
      AND b.passenger_email IS NOT NULL
      AND NOT EXISTS (
        SELECT 1 FROM users u WHERE lower(trim(u.email)) = lower(trim(b.passenger_email))
      )
    GROUP BY lower(trim(b.passenger_email))
    ORDER BY max(b.created_at) DESC
    LIMIT 500
  `);
  const iso = (v: unknown) => (v == null ? null : new Date(v as string).toISOString());
  res.json(
    resultRows<Record<string, unknown>>(result).map((r) => ({
      email: r["email"],
      name: r["name"],
      phone: r["phone"],
      trips: r["trips"],
      completed: r["completed"],
      cancelled: r["cancelled"],
      totalSpent: Number(r["total_spent"] ?? 0),
      firstBookedAt: iso(r["first_booked_at"]),
      lastPickupAt: iso(r["last_pickup_at"]),
    })),
  );
});

export default router;
