/**
 * Business and landmark search ("Hilton West Palm Beach", "Joe's Stone Crab")
 * through the Mapbox Search Box API. The geocoding endpoint the autocomplete
 * already used only knows streets and towns, so a hotel name came back as the
 * city centre or a similarly named street.
 *
 * The text handed back for a place is "<name>, <full street address>". Quotes
 * re-geocode that text; a name in front of a full address resolves to the
 * same point as the bare address, so the price is unchanged while the
 * chauffeur still sees which hotel or restaurant to go to.
 */

export type PlaceSuggestion = {
  placeId: string;
  text: string;
  mainText: string;
  secondaryText: string;
  kind: "place";
  /** Metres from the pickup, when one was given. */
  distance?: number;
};

type SearchBoxSuggestion = {
  name?: string;
  mapbox_id?: string;
  feature_type?: string;
  full_address?: string;
  address?: string;
  place_formatted?: string;
  distance?: number;
};

/** Service area is Florida; without this, searches list places in other states. */
export const FLORIDA_BBOX = "-87.7,24.4,-79.8,31.1";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Keep a caller's session token only when it is a plain UUID. */
export function sanitizeSessionToken(raw: unknown): string | null {
  return typeof raw === "string" && UUID_RE.test(raw) ? raw.toLowerCase() : null;
}

/**
 * Turn Search Box suggestions into autocomplete rows. Only points of interest
 * that carry a street address are kept: without one the quote could not be
 * priced reliably, and the geocoding rows already cover streets and towns.
 */
export function mapPlaceSuggestions(raw: SearchBoxSuggestion[] | undefined): PlaceSuggestion[] {
  const out: PlaceSuggestion[] = [];
  for (const s of raw ?? []) {
    if (s.feature_type !== "poi") continue;
    const name = s.name?.trim();
    const fullAddress = s.full_address?.trim();
    if (!name || !fullAddress || !s.address?.trim()) continue;
    out.push({
      placeId: s.mapbox_id ?? `${name}|${fullAddress}`,
      text: fullAddress.toLowerCase().startsWith(name.toLowerCase()) ? fullAddress : `${name}, ${fullAddress}`,
      mainText: name,
      secondaryText: fullAddress.replace(/, United States$/, ""),
      kind: "place",
      ...(typeof s.distance === "number" ? { distance: s.distance } : {}),
    });
  }
  return out;
}

/** Query the Search Box "suggest" endpoint. Throws on any non-OK response. */
export async function searchPlaces(opts: {
  query: string;
  token: string;
  sessionToken: string;
  proximity: string;
  /** Pickup as "lng,lat": makes Mapbox report how far each place is. */
  origin?: string;
  limit: number;
}): Promise<PlaceSuggestion[]> {
  const url = new URL("https://api.mapbox.com/search/searchbox/v1/suggest");
  url.searchParams.set("q", opts.query);
  url.searchParams.set("access_token", opts.token);
  url.searchParams.set("session_token", opts.sessionToken);
  url.searchParams.set("country", "us");
  url.searchParams.set("language", "en");
  url.searchParams.set("types", "poi");
  url.searchParams.set("limit", String(opts.limit));
  url.searchParams.set("proximity", opts.proximity);
  if (opts.origin) url.searchParams.set("origin", opts.origin);
  url.searchParams.set("bbox", FLORIDA_BBOX);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4000);
  try {
    const res = await fetch(url.toString(), { signal: controller.signal });
    if (!res.ok) throw new Error(`Search Box ${res.status}`);
    const data = (await res.json()) as { suggestions?: SearchBoxSuggestion[] };
    return mapPlaceSuggestions(data.suggestions);
  } finally {
    clearTimeout(timeout);
  }
}
