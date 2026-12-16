import { describe, expect, it, vi } from "vitest";

vi.mock("@workspace/db", () => ({ db: {}, flightLookupsTable: {} }));

import { flightKey, matchesPickupDate, planFlightLookup } from "./flightBudget";
import type { FlightStatus } from "./flightStatus";

const H = 60 * 60 * 1000;
const pickupAt = new Date("2027-01-20T18:00:00Z");
const at = (hoursFromPickup: number) => new Date(pickupAt.getTime() + hoursFromPickup * H);
const status = (scheduled: string): FlightStatus => ({
  flightNumber: "AA123",
  airline: "American",
  status: "scheduled",
  departure: { airport: "", iata: "JFK", scheduled: null, estimated: null, actual: null },
  arrival: { airport: "", iata: "MIA", scheduled, estimated: null, actual: null, terminal: null, gate: null },
  delayMinutes: null,
});
const base = { pickupAt, latest: null, callsForFlight: 0, callsThisMonth: 0 };

describe("planFlightLookup", () => {
  it("does not call days before the ride", () => {
    expect(planFlightLookup({ ...base, now: at(-48) })).toEqual({ action: "skip", reason: "outside_window" });
  });

  it("calls inside the window when nothing is cached", () => {
    expect(planFlightLookup({ ...base, now: at(-10) })).toEqual({ action: "call" });
    expect(planFlightLookup({ ...base, now: at(2) })).toEqual({ action: "call" });
  });

  it("reuses an answer for 3 hours when far, 30 minutes when near", () => {
    const far = { calledAt: at(-10), payload: null };
    expect(planFlightLookup({ ...base, now: at(-8), latest: far })).toEqual({ action: "cache", stale: false });
    expect(planFlightLookup({ ...base, now: at(-6.9), latest: far })).toEqual({ action: "call" });

    const near = { calledAt: at(-1), payload: null };
    expect(planFlightLookup({ ...base, now: at(-0.75), latest: near })).toEqual({ action: "cache", stale: false });
    expect(planFlightLookup({ ...base, now: at(-0.4), latest: near })).toEqual({ action: "call" });
  });

  it("stops at 6 calls per flight and 90 per month", () => {
    expect(planFlightLookup({ ...base, now: at(-1), callsForFlight: 6 })).toEqual({ action: "skip", reason: "flight_limit" });
    expect(planFlightLookup({ ...base, now: at(-1), callsThisMonth: 90 })).toEqual({ action: "skip", reason: "monthly_limit" });
    const old = { calledAt: at(-5), payload: null };
    expect(planFlightLookup({ ...base, now: at(-1), latest: old, callsThisMonth: 90 })).toEqual({
      action: "cache",
      stale: true,
      reason: "monthly_limit",
    });
  });
});

describe("matchesPickupDate", () => {
  it("accepts the flight around pickup and rejects another day's", () => {
    expect(matchesPickupDate(status("2027-01-20T17:30:00+00:00"), pickupAt)).toBe(true);
    expect(matchesPickupDate(status("2027-01-22T17:30:00+00:00"), pickupAt)).toBe(false);
  });
});

describe("flightKey", () => {
  it("normalises the flight number and keys by pickup date", () => {
    expect(flightKey(" aa 123", pickupAt)).toBe("AA123|2027-01-20");
  });
});
