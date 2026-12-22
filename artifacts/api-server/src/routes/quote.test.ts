import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ settings: {} as Record<string, string>, geocode: {} as Record<string, unknown[]>, route: null as null | { distance: number; duration: number }, directionsCalls: 0 }));

vi.mock("@workspace/db", () => {
  const table = (name: string) => new Proxy({ __name: name }, { get: (t, k) => (k === "__name" ? t.__name : `${name}.${String(k)}`) });
  const settingsTable = table("settings");
  const pricingRulesTable = table("pricing_rules");
  const rowsFor = (t: { __name: string }, where?: { value?: string }) => {
    if (t.__name === "settings") {
      const value = state.settings[where?.value ?? ""];
      return value == null ? [] : [{ value }];
    }
    if (t.__name === "pricing_rules") return [{ baseFare: "20", ratePerMile: "2.5", includedMiles: "8", airportSurcharge: "10", hourlyRate: "75", passengers: 3, bags: 3 }];
    return [];
  };
  return {
    db: {
      select: () => ({ from: (t: { __name: string }) => ({
        where: async (w: { value?: string }) => rowsFor(t, w),
        innerJoin: () => ({ where: async () => [] }),
      }) }),
    },
    settingsTable, pricingRulesTable, geoZonesTable: table("geo_zones"), usersTable: table("users"),
    corporateAccountsTable: table("corporate_accounts"), fixedRoutesTable: table("fixed_routes"),
    bookingsTable: table("bookings"), driversTable: table("drivers"), driverVehiclesTable: table("driver_vehicles"),
    driverServiceZonesTable: table("driver_service_zones"),
  };
});
vi.mock("drizzle-orm", async (original) => ({
  ...(await original<typeof import("drizzle-orm")>()),
  eq: (_column: unknown, value: unknown) => ({ value }),
  and: (...parts: unknown[]) => parts[0],
}));
vi.mock("../lib/serviceZones.js", () => ({ loadZoneCoverage: async () => ({}), isPickupServiceable: (point: unknown) => !!point }));

const { computeQuote, noChauffeurResponse } = await import("./quote.js");

const BRICKELL = "1001 Brickell Ave, Miami, Florida 33131, United States";
const BEACH = "2001 Collins Ave, Miami Beach, Florida 33139, United States";
const hit = (place_name: string, center: [number, number], place_type = ["address"]) => ({ place_name, center, place_type });

const trip = { pickupAddress: BRICKELL, dropoffAddress: BEACH, vehicleClass: "business", pickupAt: new Date(Date.now() + 864e5).toISOString() };

beforeEach(() => {
  process.env.MAPBOX_ACCESS_TOKEN = "test";
  state.settings = { min_charter_hours: "2" };
  state.route = { distance: 1609.344 * 10, duration: 1200 };
  state.directionsCalls = 0;
  state.geocode = { [BRICKELL]: [hit(BRICKELL, [-80.19, 25.76])], [BEACH]: [hit(BEACH, [-80.13, 25.8])] };
  vi.stubGlobal("fetch", vi.fn(async (input: string) => {
    const url = new URL(input);
    if (url.pathname.startsWith("/geocoding")) {
      const text = decodeURIComponent(url.pathname.split("/").at(-1)!.replace(/\.json$/, ""));
      return { json: async () => ({ features: state.geocode[text] ?? [] }) };
    }
    state.directionsCalls++;
    return { json: async () => (state.route ? { code: "Ok", routes: [state.route] } : { code: "NoRoute" }) };
  }));
});
afterEach(() => { vi.unstubAllGlobals(); delete process.env.MAPBOX_ACCESS_TOKEN; });

const refusal = async (input: Parameters<typeof computeQuote>[0]) => {
  const outcome = await computeQuote(input);
  return outcome.ok ? "quoted" : (outcome.body as { code: string }).code;
};

describe("a price needs a verified route", () => {
  it("prices a route Mapbox measured", async () => {
    const outcome = await computeQuote(trip);
    expect(outcome).toMatchObject({ ok: true, quote: { estimatedDistance: 10, billableMiles: 2, distanceCharge: 5, airportFee: 0 } });
  });

  it("refuses when an address cannot be found", async () => {
    expect(await refusal({ ...trip, dropoffAddress: "nowhere at all" })).toBe("ROUTE_UNVERIFIED");
  });

  it("refuses when Mapbox is not configured or finds no road", async () => {
    state.route = null;
    expect(await refusal(trip)).toBe("ROUTE_UNVERIFIED");
    delete process.env.MAPBOX_ACCESS_TOKEN;
    expect(await refusal(trip)).toBe("ROUTE_UNVERIFIED");
  });

  it("refuses a match that has nothing in common with what was typed", async () => {
    state.geocode["asdf qwerty zxcv"] = [hit("Asheville Road, Butte, Montana 59701, United States", [-112, 46])];
    expect(await refusal({ ...trip, dropoffAddress: "asdf qwerty zxcv" })).toBe("ROUTE_UNVERIFIED");
  });

  it("refuses a whole state as a destination", async () => {
    state.geocode["Florida"] = [hit("Florida, United States", [-81.5, 27.8], ["region"])];
    expect(await refusal({ ...trip, dropoffAddress: "Florida" })).toBe("ROUTE_UNVERIFIED");
  });

  it("accepts a named place in front of its street address", async () => {
    const text = `The Setai, ${BEACH}`;
    state.geocode[text] = [hit(BEACH, [-80.13, 25.8])];
    expect(await refusal({ ...trip, dropoffAddress: text })).toBe("quoted");
  });
});

describe("longest trip sold online", () => {
  const miles = (n: number) => { state.route = { distance: 1609.344 * n, duration: n * 60 }; };

  it("sells Miami to Jacksonville airport, and nothing longer", async () => {
    miles(365);
    expect(await refusal(trip)).toBe("quoted");
    miles(480);
    expect(await refusal(trip)).toBe("DISTANCE_LIMIT");
  });

  it("stays inside Florida, even when another state is closer than the limit", async () => {
    const brunswick = "1201 Glynn Ave, Brunswick, Georgia 31520, United States";
    const floridaAve = "12 Florida Ave, Savannah, Georgia 31404, United States";
    state.geocode[brunswick] = [hit(brunswick, [-81.47, 31.15])];
    state.geocode[floridaAve] = [hit(floridaAve, [-81.06, 32.05])];
    miles(330);
    expect(await refusal({ ...trip, dropoffAddress: brunswick })).toBe("OUTSIDE_FLORIDA");
    expect(await refusal({ ...trip, dropoffAddress: floridaAve })).toBe("OUTSIDE_FLORIDA");
    expect(await refusal({ ...trip, waypoints: [brunswick] })).toBe("OUTSIDE_FLORIDA");
    expect(await refusal({ ...trip, charterMode: "hourly", charterHours: 12, waypoints: [brunswick] })).toBe("OUTSIDE_FLORIDA");
    expect(await refusal({ ...trip, dropoffAddress: brunswick, skipDistanceLimit: true })).toBe("quoted");
  });

  it("follows the limit set by the admin, and ignores nonsense in it", async () => {
    miles(310);
    state.settings["max_quote_miles"] = "300";
    expect(await refusal(trip)).toBe("DISTANCE_LIMIT");
    state.settings["max_quote_miles"] = "abc";
    expect(await refusal(trip)).toBe("quoted");
  });

  it("lets an admin price a longer trip agreed by phone", async () => {
    miles(1231);
    expect(await refusal({ ...trip, skipDistanceLimit: true })).toBe("quoted");
  });
});

describe("hourly charter", () => {
  const charter = { ...trip, charterMode: "hourly", charterHours: 3 };

  it("needs at least one stop: with none it is a transfer", async () => {
    expect(await refusal(charter)).toBe("HOURLY_STOP_REQUIRED");
    expect(await refusal({ ...charter, waypoints: ["  "] })).toBe("HOURLY_STOP_REQUIRED");
  });

  it("is priced by the hour, however many stops it has", async () => {
    const fare = { ok: true, quote: { baseFare: 20, distanceCharge: 205, subtotal: 225 } };
    expect(await computeQuote({ ...charter, waypoints: [BEACH] })).toMatchObject(fare);
    expect(await computeQuote({ ...charter, waypoints: [BEACH, BRICKELL] })).toMatchObject(fare);
  });

  it("measures the stops against the miles included", async () => {
    state.route = { distance: 1609.344 * 200, duration: 14400 };
    expect(await refusal({ ...charter, waypoints: [BEACH] })).toBe("HOURLY_MILEAGE_LIMIT");
  });

  it("measures a round trip out to the stop and back", async () => {
    state.route = { distance: 1609.344 * 24, duration: 60 * 70 };
    expect(await computeQuote({ ...charter, dropoffAddress: BRICKELL, waypoints: [BEACH] })).toMatchObject({
      ok: true,
      quote: { estimatedDistance: 24, estimatedDuration: 70, subtotal: 225 },
    });
  });

  it("asks for more hours when the driving alone does not fit", async () => {
    state.route = { distance: 1609.344 * 60, duration: 3 * 3600 + 600 };
    expect(await refusal({ ...charter, waypoints: [BEACH] })).toBe("HOURLY_TIME_LIMIT");
    expect(await refusal({ ...charter, charterHours: 4, waypoints: [BEACH] })).toBe("quoted");
  });

  it("does not sell a transfer from an address to itself", async () => {
    expect(await refusal({ ...trip, dropoffAddress: BRICKELL })).toBe("ROUTE_UNVERIFIED");
  });
});

describe("POST /quote when no chauffeur is free", () => {
  it("still refuses to sell, but says what the ride would cost", async () => {
    const body = noChauffeurResponse({ vehicleClass: "suv", totalWithTax: 312.4, pickupPoint: { lat: 1, lng: 2 } } as never);
    expect(body).toMatchObject({ code: "FLEET_CAPACITY_UNAVAILABLE", estimate: { vehicleClass: "suv", totalWithTax: 312.4 } });
    expect(body.estimate).not.toHaveProperty("pickupPoint");
  });
});
