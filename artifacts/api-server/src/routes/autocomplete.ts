import { Router, type IRouter } from "express";
import { z } from "zod";
import { DEFAULT_MAX_MILES_PER_HOUR, hoursAtDistance, hoursForTrip, hoursToVisit, type LngLat } from "../lib/hourlyReach.js";
import { resolveAddress } from "../lib/pricing.js";
import { geocodeMapbox, getDirectionsDistance } from "./quote.js";
import { mapsLimiter } from "../lib/rateLimit.js";
import { getOrSetCache } from "../lib/cache.js";
import { randomUUID } from "node:crypto";
import { FLORIDA_BBOX, searchPlaces, sanitizeSessionToken, type PlaceSuggestion } from "../lib/placeSearch.js";

const router: IRouter = Router();

const SOUTH_FLORIDA_AIRPORTS: Array<{ code: string; name: string; address: string; lat: number; lng: number }> = [
  { code: "FLL", name: "Fort Lauderdale-Hollywood International Airport", address: "100 Terminal Dr, Fort Lauderdale, FL 33315", lat: 26.0742, lng: -80.1506 },
  { code: "MIA", name: "Miami International Airport", address: "2100 NW 42nd Ave, Miami, FL 33142", lat: 25.7959, lng: -80.2870 },
  { code: "PBI", name: "Palm Beach International Airport", address: "1000 James L Turnage Blvd, West Palm Beach, FL 33406", lat: 26.6832, lng: -80.0956 },
];

// All major Florida airports — shown for drop-off (statewide service)
const ALL_FLORIDA_AIRPORTS: Array<{ code: string; name: string; address: string; lat: number; lng: number }> = [
  ...SOUTH_FLORIDA_AIRPORTS,
  { code: "MCO", name: "Orlando International Airport", address: "One Jeff Fuqua Blvd, Orlando, FL 32827", lat: 28.4312, lng: -81.3081 },
  { code: "TPA", name: "Tampa International Airport", address: "4100 George J Bean Pkwy, Tampa, FL 33607", lat: 27.9756, lng: -82.5332 },
  { code: "JAX", name: "Jacksonville International Airport", address: "2400 Yankee Clipper Dr, Jacksonville, FL 32218", lat: 30.4941, lng: -81.6879 },
  { code: "RSW", name: "Southwest Florida International Airport", address: "11000 Terminal Access Rd, Fort Myers, FL 33913", lat: 26.5362, lng: -81.7552 },
  { code: "SRQ", name: "Sarasota Bradenton International Airport", address: "6000 Airport Cir, Sarasota, FL 34243", lat: 27.3954, lng: -82.5544 },
  { code: "PIE", name: "St. Pete-Clearwater International Airport", address: "14700 Terminal Blvd, Clearwater, FL 33762", lat: 27.9102, lng: -82.6874 },
  { code: "GNV", name: "Gainesville Regional Airport", address: "3880 NE 39th Ave, Gainesville, FL 32609", lat: 29.6900, lng: -82.2717 },
  { code: "TLH", name: "Tallahassee International Airport", address: "3300 Capital Circle SW, Tallahassee, FL 32310", lat: 30.3965, lng: -84.3503 },
  { code: "EYW", name: "Key West International Airport", address: "3491 S Roosevelt Blvd, Key West, FL 33040", lat: 24.5562, lng: -81.7596 },
  { code: "DAB", name: "Daytona Beach International Airport", address: "700 Catalina Dr, Daytona Beach, FL 32114", lat: 29.1799, lng: -81.0581 },
  { code: "MLB", name: "Melbourne Orlando International Airport", address: "1 Air Terminal Pkwy, Melbourne, FL 32901", lat: 28.1028, lng: -80.6453 },
  { code: "VPS", name: "Destin–Fort Walton Beach Airport", address: "1 Putt-Putt Place, Eglin AFB, FL 32542", lat: 30.4835, lng: -86.5254 },
  { code: "ECP", name: "Northwest Florida Beaches International Airport", address: "6300 West Bay Pkwy, Panama City Beach, FL 32409", lat: 30.3580, lng: -85.7954 },
  { code: "PNS", name: "Pensacola International Airport", address: "2430 Airport Blvd, Pensacola, FL 32504", lat: 30.4734, lng: -87.1866 },
  { code: "OCF", name: "Ocala International Airport", address: "1770 SW 60th Ave, Ocala, FL 34474", lat: 29.1726, lng: -82.2241 },
  { code: "SFB", name: "Orlando Sanford International Airport", address: "1200 Red Cleveland Blvd, Sanford, FL 32773", lat: 28.7776, lng: -81.2375 },
];

/** Where an address is, rounded to about half a mile so nearby pickups share
 *  the cached searches. Null when it is missing or not a real place. */
async function locate(raw: unknown, token: string | undefined): Promise<LngLat | null> {
  const address = typeof raw === "string" ? resolveAddress(raw) : "";
  if (!token || address.length < 5 || address.length > 300) return null;
  try {
    return await getOrSetCache(`place-center:${address.toLowerCase()}`, 24 * 60 * 60, async () => {
      const hit = await geocodeMapbox(address, token);
      return hit ? hit.center.map((n) => Math.round(n * 100) / 100) as LngLat : null;
    });
  } catch {
    return null;
  }
}

// Every call geocodes with our Mapbox token, so an unthrottled caller runs up
// the bill and can exhaust the quota real customers depend on.
router.get("/autocomplete", mapsLimiter(), async (req, res): Promise<void> => {
  const rawQ = (req.query["q"] as string || "").trim();
  if (rawQ.length > 200) {
    res.status(400).json({ error: "Query parameter too long (max 200 characters)" });
    return;
  }
  const query = rawQ;
  // mode=dropoff → show all FL airports; mode=pickup (default) → South FL only
  const mode = (req.query["mode"] as string || "pickup");
  const isDropoff = mode === "dropoff";
  const airportPool = isDropoff ? ALL_FLORIDA_AIRPORTS : SOUTH_FLORIDA_AIRPORTS;
  const token = process.env.MAPBOX_ACCESS_TOKEN;

  // Search around the pickup. On hourly service each place also says how many
  // hours it needs, because the miles included cover the whole trip.
  const from = await locate(req.query["from"], token);
  const hourly = req.query["hourly"] === "1" && from != null;
  const to = !hourly ? null : req.query["to"] === req.query["from"] ? from : await locate(req.query["to"], token);
  const withHours = (list: typeof airportPool) =>
    hourly ? list.map((a) => ({ ...a, hoursNeeded: hoursToVisit(from, [a.lng, a.lat], to) })) : list;

  if (!query) {
    res.json({ airports: withHours(airportPool), suggestions: [] });
    return;
  }

  // Check for airport shortcode match first
  const upperQuery = query.toUpperCase();
  const airportMatches = withHours(airportPool.filter(a =>
    a.code.includes(upperQuery) ||
    a.name.toLowerCase().includes(query.toLowerCase()) ||
    upperQuery.includes(a.code)
  ));

  if (!token) {
    res.json({ airports: airportMatches, suggestions: [] });
    return;
  }

  try {
    // Geocoding results for a given string don't change — an address is an
    // address — so a cache hit here is a free win, not a staleness trade.
    // Every keystroke of a debounced typeahead is a distinct key, but the
    // overlap across users typing the same hotel/airport/street name is
    // exactly what a 24h TTL is sized to catch.
    const proximity = from ? from.join(",") : "-80.1,26.0";
    const cacheKey = `autocomplete-near-fl:${proximity}:${query.toLowerCase()}`;
    const sessionToken = sanitizeSessionToken(req.query["session"]) ?? randomUUID();

    // Hotels, restaurants and other businesses by name. Optional on purpose:
    // if Search Box fails, the address rows below still answer exactly as
    // before, and a failure is never cached.
    const placesPromise: Promise<PlaceSuggestion[]> = query.length >= 3
      ? getOrSetCache(`autocomplete-poi-near:${proximity}:${query.toLowerCase()}`, 24 * 60 * 60, () =>
          searchPlaces({ query, token, sessionToken, proximity, origin: from ? proximity : undefined, limit: 4 }),
        ).catch(() => [])
      : Promise.resolve([]);

    const addressesPromise = getOrSetCache(cacheKey, 24 * 60 * 60, async () => {
      const url = new URL(`https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(query)}.json`);
      url.searchParams.set("access_token", token);
      url.searchParams.set("autocomplete", "true");
      url.searchParams.set("country", "us");
      url.searchParams.set("limit", "5");
      url.searchParams.set("bbox", FLORIDA_BBOX);

      url.searchParams.set("proximity", proximity);

      const response = await fetch(url.toString());
      const data = await response.json() as {
        features?: Array<{ id: string; place_name: string; text: string; center?: LngLat }>;
      };

      return (data.features || []).slice(0, 5).map(f => {
        const [mainText, ...rest] = f.place_name.split(", ");
        return {
          placeId: f.id,
          text: f.place_name,
          mainText: mainText || f.text,
          secondaryText: rest.join(", "),
          center: f.center,
        };
      });
    });

    const [places, addresses] = await Promise.all([placesPromise, addressesPromise.catch((): Awaited<typeof addressesPromise> => [])]);
    const seen = new Set(places.map((p) => p.text.toLowerCase()));
    const suggestions = [
      ...places.map(({ distance, ...row }) => ({
        ...row,
        ...(hourly && distance != null ? { hoursNeeded: hoursAtDistance(distance, from, to) } : {}),
      })),
      ...addresses.filter((a) => !seen.has(a.text.toLowerCase())).map(({ center, ...row }) => ({
        ...row,
        ...(hourly && center ? { hoursNeeded: hoursToVisit(from, center, to) } : {}),
      })),
    ].slice(0, 7);

    res.json({ airports: airportMatches, suggestions });
  } catch {
    res.json({ airports: airportMatches, suggestions: [] });
  }
});

const HourlyRoute = z.object({
  pickupAddress: z.string().trim().min(3).max(300),
  dropoffAddress: z.string().trim().min(3).max(300),
  waypoints: z.array(z.string().trim().min(3).max(300)).min(1).max(10),
});

/** Miles, driving time and hours needed for a whole hourly itinerary, so the
 *  customer learns it does not fit while choosing stops and not at the price. */
router.post("/hourly-route", mapsLimiter(), async (req, res): Promise<void> => {
  const parsed = HourlyRoute.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Pickup, a stop and a destination are required" }); return; }
  const { pickupAddress, dropoffAddress, waypoints } = parsed.data;
  const route = await getOrSetCache(
    `hourly-route:${JSON.stringify([pickupAddress, ...waypoints, dropoffAddress]).toLowerCase()}`,
    60 * 60,
    () => getDirectionsDistance(pickupAddress, dropoffAddress, waypoints),
  );
  if (!route) { res.status(422).json({ error: "This route could not be measured" }); return; }
  res.json({
    miles: route.distance,
    minutes: route.duration,
    hoursNeeded: hoursForTrip(route.distance, route.duration),
    milesPerHour: DEFAULT_MAX_MILES_PER_HOUR,
  });
});

export default router;
