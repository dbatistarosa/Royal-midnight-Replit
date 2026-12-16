import { Router } from "express";
import { z } from "zod/v4";
import { db, bookingLeadsTable } from "@workspace/db";
import { sql } from "drizzle-orm";
import { optionalAuth } from "../middleware/auth.js";
import { bookingLimiter } from "../lib/rateLimit.js";
import { normalizePhone } from "../lib/phone.js";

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

router.post("/leads", bookingLimiter(), optionalAuth, async (req, res): Promise<void> => {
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

export default router;
