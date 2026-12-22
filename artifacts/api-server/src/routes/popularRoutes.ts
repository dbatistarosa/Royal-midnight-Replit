import { Router, type IRouter } from "express";
import { and, eq, isNotNull } from "drizzle-orm";
import { db, pricingRulesTable } from "@workspace/db";
import { getOrSetCache } from "../lib/cache.js";
import { quoteLimiter } from "../lib/rateLimit.js";
import { computeQuote } from "./quote.js";

const TTL_SECONDS = 3600;

/** Trips shown with their full price on the pricing and airport pages. */
export const POPULAR_ROUTES = [
  { slug: "fll-south-beach", airport: "FLL", to: "South Beach", address: "1 Lincoln Rd, Miami Beach, FL 33139" },
  { slug: "fll-las-olas", airport: "FLL", to: "Las Olas", address: "600 E Las Olas Blvd, Fort Lauderdale, FL 33301" },
  { slug: "fll-boca-raton", airport: "FLL", to: "Boca Raton", address: "433 Plaza Real, Boca Raton, FL 33432" },
  { slug: "mia-south-beach", airport: "MIA", to: "South Beach", address: "1 Lincoln Rd, Miami Beach, FL 33139" },
  { slug: "mia-brickell", airport: "MIA", to: "Brickell", address: "1001 Brickell Ave, Miami, FL 33131" },
  { slug: "pbi-palm-beach", airport: "PBI", to: "Palm Beach", address: "1 S County Rd, Palm Beach, FL 33480" },
] as const;

type Priced = { miles: number; minutes: number; totals: Record<string, number> };

/** Priced by computeQuote, the function that also prices a real booking. */
async function priceRoute(route: (typeof POPULAR_ROUTES)[number], classes: string[]): Promise<Priced> {
  const quotes = await Promise.all(classes.map((vehicleClass) => computeQuote({
    pickupAddress: route.airport,
    dropoffAddress: route.address,
    vehicleClass,
    pickupAt: new Date().toISOString(),
    skipLeadTimeCheck: true,
  })));
  const totals: Record<string, number> = {};
  let miles = 0;
  let minutes = 0;
  quotes.forEach((outcome, i) => {
    if (!outcome.ok) throw new Error(`no price for ${route.slug}`);
    totals[classes[i]!] = outcome.quote.totalWithTax;
    miles = outcome.quote.estimatedDistance;
    minutes = outcome.quote.estimatedDuration;
  });
  return { miles, minutes, totals };
}

const router: IRouter = Router();

/** GET /popular-routes: public, the same answer for everyone. */
router.get("/popular-routes", quoteLimiter(), async (req, res): Promise<void> => {
  const rules = await db
    .select({ vehicleClass: pricingRulesTable.vehicleClass })
    .from(pricingRulesTable)
    .where(and(eq(pricingRulesTable.isActive, true), isNotNull(pricingRulesTable.vehicleClass)));
  const classes = [...new Set(rules.flatMap((r) => r.vehicleClass ?? []))].sort();

  const priced = classes.length === 0 ? [] : await Promise.all(POPULAR_ROUTES.map(async ({ address, ...route }) => {
    try {
      const price = await getOrSetCache(
        `popular-route:${route.slug}:${classes.join(",")}`,
        TTL_SECONDS,
        () => priceRoute({ ...route, address } as (typeof POPULAR_ROUTES)[number], classes),
      );
      return [{ ...route, address, ...price }];
    } catch (err) {
      req.log?.warn({ err, route: route.slug }, "popular_route_unpriced");
      return [];
    }
  }));
  const routes = priced.flat();

  // Only a complete answer is worth keeping at the edge.
  res.set("Cache-Control", routes.length === POPULAR_ROUTES.length
    ? `public, max-age=0, s-maxage=${TTL_SECONDS}`
    : "no-store");
  res.json(routes);
});

export default router;
