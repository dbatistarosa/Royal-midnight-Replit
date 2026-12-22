import { Router, type IRouter } from "express";
import { db, settingsTable, pricingRulesTable, geoZonesTable, usersTable, corporateAccountsTable, fixedRoutesTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { GetQuoteBody, GetQuoteResponse } from "@workspace/api-zod";
import { optionalAuth } from "../middleware/auth.js";
import { quoteLimiter } from "../lib/rateLimit.js";
import {
  airportCodeOf,
  isAirportTrip,
  resolveAddress,
  pointInZone,
  normalizePercentRate,
  computeFareBreakdown,
} from "../lib/pricing";
import { isPickupServiceable, loadZoneCoverage } from "../lib/serviceZones.js";
import { DEFAULT_MAX_MILES_PER_HOUR, hoursForTrip } from "../lib/hourlyReach.js";
import { fleetAvailability } from "../lib/fleetAvailability.js";

const router: IRouter = Router();

export const DEFAULT_BASE_FARES: Record<string, number> = {
  business: 55,
  suv: 75,
};

export const DEFAULT_RATE_PER_MILE: Record<string, number> = {
  business: 3.5,
  suv: 4.0,
};

export const DEFAULT_INCLUDED_MILES: Record<string, number> = {
  business: 0,
  suv: 0,
};

type GeocodeHit = { center: [number, number]; place_name?: string; place_type?: string[] };

const GENERIC_PLACE_WORDS = new Set([
  "florida", "united", "states", "usa", "street", "avenue", "ave", "road", "drive", "boulevard", "blvd", "lane", "court", "the", "and",
]);

const placeWords = (text: string) =>
  text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

/**
 * Mapbox always answers with its closest guess, even for text that is not a
 * place, and that guess was then measured and priced. Require the answer to
 * share a word with the question (first four letters, so typos still pass),
 * and to be more precise than a whole state.
 */
function isPlausibleMatch(query: string, hit: GeocodeHit): boolean {
  if (hit.place_type?.some((type) => type === "region" || type === "country")) return false;
  if (!hit.place_name) return true;
  const asked = placeWords(query);
  const named = asked.filter((w) => /[a-z]/.test(w) && w.length >= 3 && !GENERIC_PLACE_WORDS.has(w));
  const wanted = named.length ? named : asked.filter((w) => /^\d+$/.test(w));
  const found = placeWords(hit.place_name);
  return wanted.some((w) => found.some((f) => f.slice(0, 4) === w.slice(0, 4)));
}

/** Forward-geocode an address to Mapbox [lng, lat] coordinates. */
export async function geocodeMapbox(address: string, token: string): Promise<{ center: [number, number]; inFlorida: boolean } | null> {
  const url = new URL(`https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(address)}.json`);
  url.searchParams.set("access_token", token);
  url.searchParams.set("limit", "1");
  url.searchParams.set("country", "US");
  const res = await fetch(url.toString());
  const data = await res.json() as { features?: GeocodeHit[] };
  const hit = data.features?.[0];
  if (!hit || !isPlausibleMatch(address, hit)) return null;
  // The state is its own part of the name: ", Florida 33131, United States".
  // "Florida Ave, Savannah, Georgia" is not in Florida.
  const inFlorida = !hit.place_name || /(^|, )Florida( \d{5})?(,|$)/i.test(hit.place_name);
  return { center: hit.center, inFlorida };
}

export async function getDirectionsDistance(
  pickup: string,
  dropoff: string,
  waypoints?: string[],
): Promise<{ distance: number; duration: number; inFlorida: boolean } | null> {
  const token = process.env.MAPBOX_ACCESS_TOKEN;
  if (!token) return null;

  const origin = resolveAddress(pickup);
  const destination = resolveAddress(dropoff);
  const stops = (waypoints ?? []).map(resolveAddress);

  try {
    // Mapbox Directions takes coordinates, not addresses, so geocode every
    // stop first, then request the whole multi-stop route in one call.
    const places = await Promise.all([origin, ...stops, destination].map((addr) => geocodeMapbox(addr, token)));
    if (places.some((p) => !p)) return null;
    const coords = places.map((p) => p!.center);
    const inFlorida = places.every((p) => p!.inFlorida);

    // An hourly charter may simply return to its pickup. There is no road to
    // measure between a point and itself.
    if (coords.every((c) => c[0] === coords[0]![0] && c[1] === coords[0]![1])) {
      return { distance: 0, duration: 0, inFlorida };
    }

    const coordString = coords.map((c) => `${c[0]},${c[1]}`).join(";");
    const url = new URL(`https://api.mapbox.com/directions/v5/mapbox/driving/${coordString}`);
    url.searchParams.set("access_token", token);
    url.searchParams.set("geometries", "geojson");
    url.searchParams.set("overview", "false");

    const response = await fetch(url.toString());
    const data = await response.json() as {
      code: string;
      routes?: Array<{ distance: number; duration: number }>;
    };

    if (data.code !== "Ok" || !data.routes?.length) return null;

    const route = data.routes[0]!;
    return {
      distance: Math.round((route.distance / 1609.344) * 10) / 10,
      duration: Math.round(route.duration / 60),
      inFlorida,
    };
  } catch {
    return null;
  }
}

// ── Geo Zone helpers ──────────────────────────────────────────────────────────

/** Geocode an address to lat/lng via Mapbox Geocoding API (best-effort) */
async function geocodeAddress(address: string): Promise<{ lat: number; lng: number } | null> {
  const token = process.env.MAPBOX_ACCESS_TOKEN;
  if (!token) return null;
  try {
    const place = await geocodeMapbox(address, token);
    return place ? { lat: place.center[1], lng: place.center[0] } : null;
  } catch {
    return null;
  }
}

/**
 * Highest rate multiplier among active zones covering any of the given
 * addresses, plus the coordinates it geocoded on the way.
 *
 * The points come back because the caller needs the pickup coordinate anyway —
 * bookings cache it so the driver service-area filter does not have to geocode
 * every pending trip on every pool refresh. Geocoding it twice would be a
 * second billable Mapbox call for an answer already in hand.
 *
 * Zone matching itself is delegated to pointInZone() in lib/pricing.ts, which
 * the service-area filter also uses, so a trip is never priced by one
 * interpretation of a zone's geometry and dispatched by another.
 */
async function getZoneMultiplier(
  addresses: string[],
): Promise<{ multiplier: number; points: Array<{ lat: number; lng: number } | null> }> {
  const points: Array<{ lat: number; lng: number } | null> = [];
  try {
    // Explicit column list, not select(). `is_service_area` arrives with
    // migration 0009 and this project deploys code ahead of schema; a
    // select-star would fail with undefined_column, be swallowed by the catch
    // below, and silently price every trip at multiplier 1.0 — a surcharge
    // quietly not charged is the worst possible way for that to fail.
    const zones = await db
      .select({
        id: geoZonesTable.id,
        type: geoZonesTable.type,
        geometry: geoZonesTable.geometry,
        rateMultiplier: geoZonesTable.rateMultiplier,
      })
      .from(geoZonesTable)
      .where(eq(geoZonesTable.isActive, true));

    let maxMultiplier = 1.0;

    for (const address of addresses) {
      const point = await geocodeAddress(address);
      points.push(point);
      if (!point || !zones.length) continue;

      for (const zone of zones) {
        if (pointInZone(point.lat, point.lng, zone) && zone.rateMultiplier > maxMultiplier) {
          maxMultiplier = zone.rateMultiplier;
        }
      }
    }

    return { multiplier: maxMultiplier, points };
  } catch {
    return { multiplier: 1.0, points };
  }
}

async function getSetting(key: string, fallback: string): Promise<string> {
  try {
    const [row] = await db.select().from(settingsTable).where(eq(settingsTable.key, key));
    return row?.value ?? fallback;
  } catch {
    return fallback;
  }
}

/** Default minimum billable hours on an hourly charter, used until an admin
 *  sets `min_charter_hours` in Settings. */
export const DEFAULT_MIN_CHARTER_HOURS = 3;

/**
 * The admin-configured hourly-charter minimum, clamped to something sane.
 *
 * A missing, blank or nonsense value must not become a floor of NaN (which
 * compares false against everything and silently disables the rule) or a floor
 * of 500 hours (which would reject every charter). Both directions of a typo in
 * Settings degrade to "no worse than the default".
 */
export async function getMinCharterHours(): Promise<number> {
  const raw = parseFloat(await getSetting("min_charter_hours", String(DEFAULT_MIN_CHARTER_HOURS)));
  if (!Number.isFinite(raw) || raw < 1) return 1;
  return Math.min(raw, 24);
}

/** Longest point-to-point trip priced online, in road miles, until an admin
 *  sets `max_quote_miles` in Settings. Miami to Jacksonville airport, with a
 *  little room for the Miami end. */
export const DEFAULT_MAX_QUOTE_MILES = 375;

const OUTSIDE_FLORIDA: QuoteOutcome = {
  ok: false,
  status: 422,
  body: {
    error: "Online prices cover trips within Florida. Trips to other states are quoted personally.",
    code: "OUTSIDE_FLORIDA",
  },
};

async function getMaxQuoteMiles(): Promise<number> {
  const raw = parseFloat(await getSetting("max_quote_miles", ""));
  return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_MAX_QUOTE_MILES;
}

/** Fetch active pricing rule for a given vehicle class from the DB.
 *  Falls back to hardcoded defaults if none found — the DB row (set via
 *  /admin/pricing) is always authoritative when it exists. */
async function getPricingForClass(vc: string): Promise<{ baseFare: number; ratePerMile: number; includedMiles: number; airportFee: number; hourlyRate: number | null }> {
  try {
    const [rule] = await db
      .select()
      .from(pricingRulesTable)
      .where(and(eq(pricingRulesTable.vehicleClass, vc), eq(pricingRulesTable.isActive, true)));

    if (rule) {
      return {
        baseFare: parseFloat(rule.baseFare ?? "0") || (DEFAULT_BASE_FARES[vc] ?? 35),
        ratePerMile: parseFloat(rule.ratePerMile ?? "0") || (DEFAULT_RATE_PER_MILE[vc] ?? 2.5),
        includedMiles: parseFloat(rule.includedMiles ?? "0") || 0,
        airportFee: parseFloat(rule.airportSurcharge ?? "0") || 0,
        hourlyRate: rule.hourlyRate != null ? parseFloat(rule.hourlyRate) || null : null,
      };
    }
  } catch {
    // fall through to defaults
  }

  return {
    baseFare: DEFAULT_BASE_FARES[vc] ?? 35,
    ratePerMile: DEFAULT_RATE_PER_MILE[vc] ?? 2.5,
    includedMiles: DEFAULT_INCLUDED_MILES[vc] ?? 0,
    airportFee: 0,
    hourlyRate: null,
  };
}

/** The public catalog is also the capacity contract enforced by the server. */
export async function vehicleClassFits(
  vehicleClass: string,
  passengers: number,
  luggage: number,
): Promise<boolean> {
  const [rule] = await db
    .select({ passengers: pricingRulesTable.passengers, bags: pricingRulesTable.bags })
    .from(pricingRulesTable)
    .where(
      and(
        eq(pricingRulesTable.vehicleClass, vehicleClass),
        eq(pricingRulesTable.isActive, true),
      ),
    );
  return !!rule && rule.passengers != null && rule.bags != null
    && passengers <= rule.passengers && luggage <= rule.bags;
}

// Hourly charter rates per vehicle class ($/hr, before tax) — only used when a
// vehicle class has no admin-set hourlyRate on its pricing_rules row.
/**
 * The hourly rate a charter of this vehicle class is quoted at: the admin-set
 * rate on the pricing rule when there is one, otherwise the built-in default.
 *
 * Exported so booking creation can freeze the same number onto the row that the
 * customer was quoted, rather than re-deriving it later and risking a different
 * answer if pricing changed in between.
 */
export async function resolveHourlyRate(vehicleClass: string): Promise<number> {
  const { hourlyRate, baseFare } = await getPricingForClass(vehicleClass);
  return hourlyRate ?? HOURLY_RATES[vehicleClass] ?? Math.round(baseFare * 1.5 * 100) / 100;
}

export { DEFAULT_MAX_MILES_PER_HOUR };

export const HOURLY_RATES: Record<string, number> = {
  business: 95,
  suv: 125,
};

/** A logged-in corporate user's company-level volume discount (0 if none, or
 *  if the caller isn't a corporate user / has no linked billing account yet). */
async function getCorporateDiscountPct(userId: number | undefined): Promise<number> {
  if (!userId) return 0;
  try {
    const [row] = await db
      .select({ pct: corporateAccountsTable.volumeDiscountPct, status: corporateAccountsTable.status })
      .from(usersTable)
      .innerJoin(corporateAccountsTable, eq(usersTable.corporateAccountId, corporateAccountsTable.id))
      .where(eq(usersTable.id, userId));
    if (!row || row.status !== "active") return 0;
    return parseFloat(row.pct) || 0;
  } catch {
    return 0;
  }
}

// ── Shared quote engine ───────────────────────────────────────────────────────
// This logic used to live inline in the POST /quote handler, which meant the
// only way to price a trip was to answer an HTTP request. Booking creation
// therefore had no choice but to trust the price the client sent. Extracting it
// lets the server re-derive the fare itself at booking time (CN-001).
// The /quote handler below is now a thin wrapper — behaviour is unchanged.

export interface QuoteInput {
  pickupAddress: string;
  dropoffAddress: string;
  vehicleClass: string;
  pickupAt: string;
  waypoints?: string[] | undefined;
  charterMode?: string | undefined;
  charterHours?: number | undefined;
  /** Logged-in caller, used for the corporate volume discount. */
  userId?: number | undefined;
  /** Add-ons already priced from extra_services. Included in the taxable base
   *  so tax and the card fee are charged on them; omitted (0) by the public
   *  /quote endpoint, which runs before add-ons are chosen. */
  extrasTotal?: number | undefined;
  /** Admin-created bookings bypass the customer-facing lead-time rule. */
  skipLeadTimeCheck?: boolean | undefined;
  /** Admins take charter bookings by phone and may agree a shorter block than
   *  the published minimum; the rule is for the public booking form. */
  skipCharterMinimumCheck?: boolean | undefined;
  /** Admins may price a trip longer than the online limit, agreed by phone. */
  skipDistanceLimit?: boolean | undefined;
}

export interface QuoteBreakdown {
  vehicleClass: string;
  estimatedPrice: number;
  baseFare: number;
  includedMiles: number;
  billableMiles: number;
  distanceCharge: number;
  airportFee: number;
  surgeAdjustment: number;
  subtotal: number;
  /** Add-ons folded into this quote (0 for the public /quote endpoint). */
  extrasTotal: number;
  /** subtotal + extrasTotal — what tax and the card fee are charged on. */
  taxableSubtotal: number;
  taxRate: number;
  taxAmount: number;
  cardProcessingFeeRate: number;
  cardProcessingFee: number;
  totalWithTax: number;
  estimatedDuration: number;
  estimatedDistance: number;
  currency: string;
  fixedRoutePrice?: number | null;
  fixedRouteId?: number | null;
  /** Geocoded pickup coordinate, resolved while checking zone pricing.
   *
   *  Booking creation caches this on the row so the driver service-area filter
   *  can test "is this pickup in that zone?" without geocoding every pending
   *  trip on every pool refresh. Null when Mapbox is unconfigured or the
   *  address could not be resolved — callers treat that as "location unknown",
   *  never as "out of area". Not part of the customer-facing quote response. */
  pickupPoint?: { lat: number; lng: number } | null;
}

export type QuoteOutcome =
  | { ok: true; quote: QuoteBreakdown }
  | { ok: false; status: number; body: unknown };

export async function computeQuote(input: QuoteInput): Promise<QuoteOutcome> {
  const { pickupAddress, dropoffAddress, pickupAt } = input;
  const vc = input.vehicleClass;

  // Multi-stop + charter extensions (not in the generated Zod schema yet)
  const waypoints: string[] = (input.waypoints ?? []).filter(
    w => typeof w === "string" && w.trim(),
  );
  const charterMode: string = input.charterMode ?? "route";
  const charterHours: number = input.charterHours ?? 0;

  // Validate minimum lead time
  if (!input.skipLeadTimeCheck) {
    const minHoursStr = await getSetting("min_booking_hours", "2");
    const minHours = parseFloat(minHoursStr);
    const pickupDate = new Date(pickupAt);
    const leadTimeHours = (pickupDate.getTime() - Date.now()) / (1000 * 60 * 60);
    if (leadTimeHours < minHours) {
      return {
        ok: false,
        status: 400,
        body: {
          error: `Bookings require at least ${minHours} hour${minHours !== 1 ? "s" : ""} advance notice. Please select a later time.`,
          code: "LEAD_TIME_VIOLATION",
          minHours,
        },
      };
    }
  }

  // Minimum billable duration on an hourly charter. Distinct from
  // min_booking_hours, which is how far ahead a ride must be booked — these
  // were conflated, and the charter stepper enforced a hardcoded floor of one
  // hour that no setting could raise. Checked here rather than only in the
  // booking form so the price a caller is quoted always reflects the policy,
  // whichever client asked for it.
  if (charterMode === "hourly" && !input.skipCharterMinimumCheck) {
    const minCharterHours = await getMinCharterHours();
    if (charterHours < minCharterHours) {
      return {
        ok: false,
        status: 400,
        body: {
          error: `Hourly charters have a ${minCharterHours}-hour minimum. Please select ${minCharterHours} hours or more.`,
          code: "CHARTER_MINIMUM_VIOLATION",
          minCharterHours,
        },
      };
    }
  }

  // With no stop it is a transfer, which is sold by distance.
  if (charterMode === "hourly" && waypoints.length === 0) {
    return {
      ok: false,
      status: 400,
      body: {
        error: "Hourly service needs at least one stop before the final destination.",
        code: "HOURLY_STOP_REQUIRED",
      },
    };
  }

  // Get Florida tax rate from settings (stored as decimal: 0.07 = 7%, or as a
  // whole percent like 7 — normalizePercentRate() handles both forms)
  const taxRateStr = await getSetting("florida_tax_rate", "0.07");
  const taxRate = normalizePercentRate(parseFloat(taxRateStr));

  // Get pricing rule from DB for this vehicle class
  const { baseFare, ratePerMile, includedMiles: ruleIncludedMiles, airportFee: ruleAirportFee, hourlyRate: ruleHourlyRate } = await getPricingForClass(vc);

  let distanceCharge: number;
  let estimatedDistance: number;
  let estimatedDuration: number;
  let includedMiles: number;
  let billableMiles: number;

  if (charterMode === "hourly" && charterHours > 0) {
    // Hourly charter — price is time-based, not distance-based, so the
    // included-miles allowance (which is mileage pricing) doesn't apply.
    const hourlyRate = ruleHourlyRate ?? HOURLY_RATES[vc] ?? baseFare * 1.5;
    distanceCharge = Math.round((hourlyRate * charterHours - baseFare) * 100) / 100;
    if (distanceCharge < 0) distanceCharge = 0;
    const mapsResult = await getDirectionsDistance(pickupAddress, dropoffAddress, waypoints);
    if (!mapsResult) {
      return {
        ok: false,
        status: 422,
        body: {
          error: "We could not verify the complete hourly itinerary. Please select each address from the suggestions.",
          code: "HOURLY_ROUTE_UNVERIFIED",
        },
      };
    }
    if (!mapsResult.inFlorida && !input.skipDistanceLimit) return OUTSIDE_FLORIDA;
    estimatedDistance = mapsResult.distance;
    estimatedDuration = mapsResult.duration;
    const allowedMiles = charterHours * DEFAULT_MAX_MILES_PER_HOUR;
    const hoursNeeded = hoursForTrip(estimatedDistance, estimatedDuration);
    if (estimatedDistance > allowedMiles) {
      return {
        ok: false,
        status: 400,
        body: {
          error: `This itinerary is ${estimatedDistance.toFixed(1)} miles, above the ${allowedMiles}-mile allowance for ${charterHours} hours. Please select ${hoursNeeded} hours or more, or shorten the route.`,
          code: "HOURLY_MILEAGE_LIMIT",
          hoursNeeded,
          estimatedDistance,
          allowedMiles,
        },
      };
    }
    // Driving alone, before any waiting at the stops.
    if (estimatedDuration > charterHours * 60) {
      return {
        ok: false,
        status: 400,
        body: {
          error: `Driving this itinerary takes about ${(estimatedDuration / 60).toFixed(1)} hours, more than the ${charterHours} booked. Please select ${hoursNeeded} hours or more.`,
          code: "HOURLY_TIME_LIMIT",
          hoursNeeded,
        },
      };
    }
    includedMiles = 0;
    billableMiles = 0;
  } else {
    // Route-based (single or multi-stop)
    const mapsResult = await getDirectionsDistance(pickupAddress, dropoffAddress, waypoints.length > 0 ? waypoints : undefined);
    // No measured route, no price: a guessed distance was sold as a fixed fare.
    if (!mapsResult || mapsResult.distance <= 0) {
      return {
        ok: false,
        status: 422,
        body: {
          error: "We could not find a driving route between these addresses. Please choose each address from the suggestions.",
          code: "ROUTE_UNVERIFIED",
        },
      };
    }
    if (!mapsResult.inFlorida && !input.skipDistanceLimit) return OUTSIDE_FLORIDA;
    estimatedDistance = mapsResult.distance;
    estimatedDuration = mapsResult.duration;
    const maxMiles = input.skipDistanceLimit ? Infinity : await getMaxQuoteMiles();
    if (estimatedDistance > maxMiles) {
      return {
        ok: false,
        status: 422,
        body: {
          error: `This trip is about ${Math.round(estimatedDistance)} miles. Trips over ${maxMiles} miles are quoted personally.`,
          code: "DISTANCE_LIMIT",
          estimatedDistance,
          maxMiles,
        },
      };
    }
    includedMiles = ruleIncludedMiles;
    // Base fare already covers the first `includedMiles` miles — only the
    // remainder is billed at the per-mile rate.
    billableMiles = Math.round(Math.max(0, estimatedDistance - includedMiles) * 10) / 10;
    distanceCharge = Math.round(billableMiles * ratePerMile * 100) / 100;
  }

  // Airport fee: apply from pricing rule if either endpoint is an airport
  const allAddresses = [pickupAddress, dropoffAddress, ...waypoints];
  const isAirport = allAddresses.some(a => isAirportTrip(a));
  const airportFee = isAirport ? ruleAirportFee : 0;

  // Geo zone pricing modifier (checked against all route addresses). The first
  // entry of `points` is the pickup, which the caller caches on the booking for
  // the driver service-area filter.
  const { multiplier: zoneMultiplier, points: routePoints } = await getZoneMultiplier(allAddresses.map(resolveAddress));
  const pickupPoint = routePoints[0] ?? null;

  const coverage = await loadZoneCoverage(0);
  if (!isPickupServiceable(pickupPoint, coverage)) {
    return {
      ok: false,
      status: 422,
      body: {
        error: "Pickup is outside our currently staffed service area. Destinations and intermediate stops may still be anywhere.",
        code: "PICKUP_OUTSIDE_SERVICE_AREA",
      },
    };
  }

  // Card processing fee, passed through to the customer and shown as its
  // own line item (admin-configurable via the `cc_fee_pct` setting).
  const ccFeeRateStr = await getSetting("cc_fee_pct", "0");
  const cardProcessingFeeRate = normalizePercentRate(parseFloat(ccFeeRateStr));

  // Corporate volume discount — only applies to a logged-in corporate user
  // with an active billing account; anonymous/passenger quotes are unaffected.
  const corporateDiscountPct = await getCorporateDiscountPct(input.userId);

  const extrasTotal = Math.max(0, input.extrasTotal ?? 0);

  const { subtotal, surgeAdjustment, taxableSubtotal, taxAmount, cardProcessingFee, totalWithTax } = computeFareBreakdown({
    baseFare,
    distanceCharge,
    airportFee,
    zoneMultiplier,
    corporateDiscountPct,
    extrasTotal,
    taxRate,
    cardProcessingFeeRate,
  });

  // ── Fixed hotel-to-airport route detection ────────────────────────────────
  // Route rows store lower-case airport codes.
  const detectAirportCode = (addr: string) => airportCodeOf(addr)?.toLowerCase() ?? null;

  const norm = (s: string) => s.toLowerCase().replace(/[^\w\s]/g, " ").replace(/\s+/g, " ").trim();

  // Does this free-form address refer to the route's hotel? Matches on the
  // hotel name OR the street line of the stored address (split on commas
  // BEFORE normalizing — norm() strips commas, which used to break this).
  function hotelMatch(address: string, name: string, addr: string): boolean {
    const full = norm(address);
    const n = norm(name);
    if (n.length > 3 && full.includes(n)) return true;
    const street = norm(addr.split(",")[0] ?? "");
    if (street.length > 4 && full.includes(street)) return true;
    const addrStreet = norm(address.split(",")[0] ?? "");
    if (addrStreet.length > 4 && norm(addr).includes(addrStreet)) return true;
    return false;
  }

  let fixedRoutePrice: number | null = null;
  let fixedRouteId: number | null = null;
  // Flat rates are point-to-point products only: hourly charters and
  // multi-stop itineraries always use their computed pricing.
  const flatRateEligible = charterMode === "route" && waypoints.length === 0;
  if (flatRateEligible) try {
    // Fetch ALL active routes — class matching is done in code to support
    // new multi-class airportsJson format alongside legacy single-class rows.
    const activeRoutes = await db.select().from(fixedRoutesTable)
      .where(eq(fixedRoutesTable.isActive, true));

    const airportInDropoff = detectAirportCode(dropoffAddress);
    const airportInPickup = detectAirportCode(pickupAddress);

    for (const route of activeRoutes) {
      // Flat rates apply in BOTH directions: hotel → airport and airport → hotel.
      let matchedAirport: string | null = null;
      let airportSideAddress = "";
      if (airportInDropoff && hotelMatch(pickupAddress, route.originName, route.originAddress)) {
        matchedAirport = airportInDropoff;
        airportSideAddress = dropoffAddress;
      } else if (airportInPickup && hotelMatch(dropoffAddress, route.originName, route.originAddress)) {
        matchedAirport = airportInPickup;
        airportSideAddress = pickupAddress;
      } else if (!route.airportsJson?.length && hotelMatch(pickupAddress, route.originName, route.originAddress)) {
        // Legacy rows can still match the airport by destination name/code text
        // even when keyword detection found nothing.
        airportSideAddress = dropoffAddress;
      } else {
        continue;
      }

      // New multi-airport format (airportsJson present)
      if (route.airportsJson?.length) {
        if (!matchedAirport) continue;
        const apt = route.airportsJson.find(
          a => a.code.toLowerCase() === matchedAirport,
        );
        if (!apt) continue;
        const price = apt.prices[vc];
        if (price == null) continue;
        fixedRoutePrice = price;
        fixedRouteId = route.id;
        break;
      }

      // Legacy single-class format
      if (route.vehicleClass !== vc && route.vehicleClass !== "all") continue;
      const airportSideLower = airportSideAddress.toLowerCase();
      const legacyDestMatch = (matchedAirport && matchedAirport === route.destinationCode.toLowerCase()) ||
        airportSideLower.includes(route.destinationCode.toLowerCase()) ||
        airportSideLower.includes(route.destinationName.toLowerCase().split("(")[0]!.trim());
      if (!legacyDestMatch) continue;
      fixedRoutePrice = parseFloat(String(route.fixedPrice));
      fixedRouteId = route.id;
      break;
    }
  } catch { /* fixed-route lookup is non-fatal */ }

  // When a flat rate applies, recalculate the full fare breakdown using the
  // fixed price as the base — so tax and CC fee are computed on the flat rate,
  // not the distance-computed price. Airport fee is $0 (already baked into flat rate).
  if (fixedRoutePrice != null) {
    const fixedBreakdown = computeFareBreakdown({
      baseFare: fixedRoutePrice,
      distanceCharge: 0,
      airportFee: 0,
      zoneMultiplier: 1,
      corporateDiscountPct,
      extrasTotal,
      taxRate,
      cardProcessingFeeRate,
    });
    return {
      ok: true,
      quote: {
        vehicleClass: vc,
        estimatedPrice: fixedBreakdown.subtotal,
        baseFare: fixedRoutePrice,
        includedMiles: 0,
        billableMiles: 0,
        distanceCharge: 0,
        airportFee: 0,
        surgeAdjustment: 0,
        subtotal: fixedBreakdown.subtotal,
        extrasTotal: fixedBreakdown.extrasTotal,
        taxableSubtotal: fixedBreakdown.taxableSubtotal,
        taxRate,
        taxAmount: fixedBreakdown.taxAmount,
        cardProcessingFeeRate,
        cardProcessingFee: fixedBreakdown.cardProcessingFee,
        totalWithTax: fixedBreakdown.totalWithTax,
        estimatedDuration,
        estimatedDistance,
        currency: "USD",
        fixedRoutePrice,
        fixedRouteId,
        pickupPoint,
      },
    };
  }

  return {
    ok: true,
    quote: {
      vehicleClass: vc,
      estimatedPrice: subtotal,
      baseFare,
      includedMiles,
      billableMiles,
      distanceCharge,
      airportFee,
      surgeAdjustment,
      subtotal,
      extrasTotal,
      taxableSubtotal,
      taxRate,
      taxAmount,
      cardProcessingFeeRate,
      cardProcessingFee,
      totalWithTax,
      estimatedDuration,
      estimatedDistance,
      currency: "USD",
      pickupPoint,
    },
  };
}

/** Read the multi-stop / charter extensions that aren't in the generated Zod
 *  schema yet. `waypoints` arrives as an array from /quote but as a JSON string
 *  from the booking form, so both shapes are accepted. */
export function readQuoteExtensions(rawBody: unknown): {
  waypoints: string[];
  charterMode: string;
  charterHours: number;
} {
  const body = (rawBody ?? {}) as Record<string, unknown>;

  let waypoints: string[] = [];
  if (Array.isArray(body["waypoints"])) {
    waypoints = body["waypoints"] as string[];
  } else if (typeof body["waypoints"] === "string" && body["waypoints"]) {
    try {
      const decoded = JSON.parse(body["waypoints"] as string);
      if (Array.isArray(decoded)) waypoints = decoded as string[];
    } catch {
      // malformed waypoints — price as a point-to-point trip
    }
  }

  return {
    waypoints: waypoints.filter(w => typeof w === "string" && w.trim()),
    charterMode: typeof body["charterMode"] === "string" ? (body["charterMode"] as string) : "route",
    charterHours: typeof body["charterHours"] === "number" ? (body["charterHours"] as number) : 0,
  };
}

/** Not sellable, but still worth a price: the site offers to source the ride
 *  and needs to say roughly what it would cost. Always an error status, so no
 *  client can mistake the estimate for something it may charge. */
export function noChauffeurResponse(quote: QuoteBreakdown) {
  return {
    error: "No chauffeur and vehicle in this category are available for that time and area.",
    code: "FLEET_CAPACITY_UNAVAILABLE",
    estimate: GetQuoteResponse.partial().parse(quote),
  };
}

// The most expensive public endpoint: geocoding plus a Directions call per
// request, both billed to our Mapbox account.
router.post("/quote", quoteLimiter(), optionalAuth, async (req, res): Promise<void> => {
  const parsed = GetQuoteBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json(parsed.error.issues);
    return;
  }

  const ext = readQuoteExtensions(req.body);
  const luggage = parsed.data.luggage ?? 0;
  if (!(await vehicleClassFits(parsed.data.vehicleClass, parsed.data.passengers, luggage))) {
    res.status(409).json({
      error: "This vehicle category cannot carry both the selected passengers and luggage.",
      code: "VEHICLE_CAPACITY_EXCEEDED",
    });
    return;
  }
  // Admins price bookings they take by phone, which are routinely inside the
  // customer-facing 2-hour lead time and sometimes below the charter minimum
  // (a shorter block agreed verbally). POST /bookings has always waived both
  // rules for an admin caller; this endpoint answers the same question and had
  // not, so the admin "New Booking" form's live quote 400'd on exactly the
  // walk-in/same-day trips it exists to price, with nothing shown for it —
  // the client swallows quote errors and just leaves the price blank.
  const isAdmin = req.currentUser?.role === "admin";
  const outcome = await computeQuote({
    pickupAddress: parsed.data.pickupAddress,
    dropoffAddress: parsed.data.dropoffAddress,
    vehicleClass: parsed.data.vehicleClass as string,
    pickupAt: parsed.data.pickupAt,
    waypoints: ext.waypoints,
    charterMode: ext.charterMode,
    charterHours: ext.charterHours,
    userId: req.currentUser?.userId,
    skipLeadTimeCheck: isAdmin,
    skipCharterMinimumCheck: isAdmin,
    skipDistanceLimit: isAdmin,
  });

  if (!outcome.ok) {
    res.status(outcome.status).json(outcome.body);
    return;
  }

  if (!isAdmin) {
    const fleet = await fleetAvailability({
      pickupPoint: outcome.quote.pickupPoint ?? null,
      pickupAt: parsed.data.pickupAt,
      estimatedDurationMinutes: outcome.quote.estimatedDuration,
      charterMode: ext.charterMode,
      charterHours: ext.charterHours,
      vehicleClass: parsed.data.vehicleClass,
      passengers: parsed.data.passengers,
      luggageCount: luggage,
    });
    if (!fleet.available) {
      res.status(409).json(noChauffeurResponse(outcome.quote));
      return;
    }
  }

  res.json(GetQuoteResponse.parse(outcome.quote));
});

export default router;
