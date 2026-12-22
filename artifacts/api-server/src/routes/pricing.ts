import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, pricingRulesTable } from "@workspace/db";
import { requireAdmin } from "../middleware/auth.js";
import {
  ListPricingRulesResponse,
  CreatePricingRuleBody,
  UpdatePricingRuleParams,
  UpdatePricingRuleBody,
  UpdatePricingRuleResponse,
  DeletePricingRuleParams,
} from "@workspace/api-zod";
import { classesWithChauffeur } from "../lib/fleetAvailability.js";
import { getOrSetCache, invalidateCache } from "../lib/cache.js";

const PRICING_CACHE_KEY = "pricing:rules";

const router: IRouter = Router();

function parseRule(r: typeof pricingRulesTable.$inferSelect) {
  return {
    ...r,
    baseFare: parseFloat(r.baseFare ?? "0"),
    ratePerMile: parseFloat(r.ratePerMile ?? "0"),
    includedMiles: parseFloat(r.includedMiles ?? "0"),
    airportSurcharge: parseFloat(r.airportSurcharge ?? "0"),
    hourlyRate: r.hourlyRate != null ? parseFloat(r.hourlyRate) : null,
    createdAt: r.createdAt.toISOString(),
  };
}

router.get("/pricing", async (_req, res): Promise<void> => {
  const rules = await getOrSetCache(PRICING_CACHE_KEY, 300, async () => {
    const rows = await db.select().from(pricingRulesTable);
    // A label, not a gate: if this lookup fails the price list still loads, and
    // the quote decides what can be sold.
    const served = await classesWithChauffeur().catch(() => null);
    return rows.map((r) => ({
      ...parseRule(r),
      onRequest: !!served && !!r.vehicleClass && !served(r.vehicleClass),
    }));
  });
  res.json(ListPricingRulesResponse.parse(rules));
});

router.post("/pricing", requireAdmin, async (req, res): Promise<void> => {
  const parsed = CreatePricingRuleBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [rule] = await db
    .insert(pricingRulesTable)
    .values({
      ...parsed.data,
      baseFare: String(parsed.data.baseFare),
      ratePerMile: String(parsed.data.ratePerMile),
      includedMiles: String(parsed.data.includedMiles ?? 0),
      airportSurcharge: String(parsed.data.airportSurcharge),
      hourlyRate: parsed.data.hourlyRate != null ? String(parsed.data.hourlyRate) : null,
      sortOrder: parsed.data.sortOrder ?? 0,
    })
    .returning();

  await invalidateCache(PRICING_CACHE_KEY);
  res.status(201).json(parseRule(rule));
});

router.patch("/pricing/:id", requireAdmin, async (req, res): Promise<void> => {
  const params = UpdatePricingRuleParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const parsed = UpdatePricingRuleBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const updateData: Record<string, unknown> = {};
  if (parsed.data.name != null) updateData.name = parsed.data.name;
  if (parsed.data.baseFare != null) updateData.baseFare = String(parsed.data.baseFare);
  if (parsed.data.ratePerMile != null) updateData.ratePerMile = String(parsed.data.ratePerMile);
  if (parsed.data.includedMiles != null) updateData.includedMiles = String(parsed.data.includedMiles);
  if (parsed.data.airportSurcharge != null) updateData.airportSurcharge = String(parsed.data.airportSurcharge);
  if (parsed.data.hourlyRate != null) updateData.hourlyRate = String(parsed.data.hourlyRate);
  if (parsed.data.description != null) updateData.description = parsed.data.description;
  if (parsed.data.category != null) updateData.category = parsed.data.category;
  if (parsed.data.passengers != null) updateData.passengers = parsed.data.passengers;
  if (parsed.data.bags != null) updateData.bags = parsed.data.bags;
  if (parsed.data.imageUrl != null) updateData.imageUrl = parsed.data.imageUrl;
  if (parsed.data.sortOrder != null) updateData.sortOrder = parsed.data.sortOrder;
  if (parsed.data.isActive != null) updateData.isActive = parsed.data.isActive;

  const [rule] = await db
    .update(pricingRulesTable)
    .set(updateData)
    .where(eq(pricingRulesTable.id, params.data.id))
    .returning();

  if (!rule) {
    res.status(404).json({ error: "Pricing rule not found" });
    return;
  }

  await invalidateCache(PRICING_CACHE_KEY);
  res.json(UpdatePricingRuleResponse.parse(parseRule(rule)));
});

router.delete("/pricing/:id", requireAdmin, async (req, res): Promise<void> => {
  const params = DeletePricingRuleParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  await db.delete(pricingRulesTable).where(eq(pricingRulesTable.id, params.data.id));
  await invalidateCache(PRICING_CACHE_KEY);
  res.sendStatus(204);
});

export default router;
