import { describe, expect, it } from "vitest";
import { byReach, drivingSummary, endsAtPickup, hourlyFit, routeToMeasure, missingHourlyStop, stopsFor, tripEnd } from "./itinerary";

const PICKUP = "1395 Brickell Ave, Miami, Florida 33131";
const DROPOFF = "1001 Ocean Dr, Miami Beach, Florida 33139";

describe("where a trip ends", () => {
  it("brings an hourly round trip back to the pickup", () => {
    expect(tripEnd({ charterMode: "hourly", roundTrip: true, pickup: PICKUP, dropoff: DROPOFF })).toBe(PICKUP);
  });
  it("lets an hourly trip end somewhere else", () => {
    expect(tripEnd({ charterMode: "hourly", roundTrip: false, pickup: PICKUP, dropoff: DROPOFF })).toBe(DROPOFF);
  });
  it("never turns a transfer into a round trip", () => {
    expect(tripEnd({ charterMode: "route", roundTrip: true, pickup: PICKUP, dropoff: DROPOFF })).toBe(DROPOFF);
  });
  it("asks for a dropoff again once the trip no longer returns to the pickup", () => {
    expect(tripEnd({ charterMode: "route", roundTrip: true, pickup: PICKUP, dropoff: PICKUP })).toBe("");
    expect(tripEnd({ charterMode: "hourly", roundTrip: false, pickup: PICKUP, dropoff: PICKUP })).toBe("");
  });
  it("starts as a round trip unless another destination was already given", () => {
    expect(endsAtPickup(PICKUP, "")).toBe(true);
    expect(endsAtPickup(PICKUP, PICKUP)).toBe(true);
    expect(endsAtPickup(PICKUP, DROPOFF)).toBe(false);
  });
});

describe("driving summary of an hourly trip", () => {
  it("shows the miles and driving time of the planned route", () => {
    expect(drivingSummary({ estimatedDistance: 24.3, estimatedDuration: 70 })).toBe("24.3 mi · 1 h 10 min driving");
    expect(drivingSummary({ estimatedDistance: 8, estimatedDuration: 25 })).toBe("8 mi · 25 min driving");
    expect(drivingSummary({ estimatedDistance: 60, estimatedDuration: 120 })).toBe("60 mi · 2 h driving");
  });
  it("says nothing when no stops were planned", () => {
    expect(drivingSummary({ estimatedDistance: 0, estimatedDuration: 0 })).toBeNull();
  });
});

describe("the stops of an hourly trip", () => {
  it("always has a stop to fill in", () => {
    expect(stopsFor("hourly", [])).toEqual([""]);
    expect(stopsFor("hourly", ["Prime 112", ""])).toEqual(["Prime 112", ""]);
  });
  it("leaves no empty stop behind when it becomes a transfer", () => {
    expect(stopsFor("route", ["", "Prime 112"])).toEqual(["Prime 112"]);
  });
  it("is missing one until an address is written", () => {
    expect(missingHourlyStop("hourly", ["", "  "])).toBe(true);
    expect(missingHourlyStop("hourly", ["", "Prime 112"])).toBe(false);
    expect(missingHourlyStop("route", [])).toBe(false);
  });
});

describe("miles included in the hours booked", () => {
  const far = { miles: 340, minutes: 330, hoursNeeded: 12, milesPerHour: 30 };
  it("tells the customer the whole trip is counted, and how many hours it takes", () => {
    expect(hourlyFit(far, 4)).toEqual({
      fits: false, hoursNeeded: 12,
      message: "This trip is 340 miles in total. 4 hours include 120 miles for the whole trip, so it needs at least 12 hours.",
    });
  });
  it("names the driving time when the miles are fine", () => {
    expect(hourlyFit({ miles: 60, minutes: 190, hoursNeeded: 4, milesPerHour: 30 }, 3).message)
      .toBe("Driving this trip takes about 3 h 10 min, so it needs at least 4 hours.");
  });
  it("confirms a trip that fits", () => {
    expect(hourlyFit({ miles: 102, minutes: 125, hoursNeeded: 4, milesPerHour: 30 }, 4)).toMatchObject({
      fits: true, message: "This trip is 102 of the 120 miles included in 4 hours.",
    });
  });
  it("is measured once every address was chosen, not while typing", () => {
    expect(routeToMeasure(PICKUP, PICKUP, ["Prim"])).toBeNull();
    expect(routeToMeasure(PICKUP, "", ["Prime 112, 112 Ocean Dr, Miami Beach"])).toBeNull();
    expect(routeToMeasure("PBI - Palm Beach International Airport", "1 A St, Miami", ["2 B St, Miami", ""]))
      .toEqual({ pickupAddress: "PBI - Palm Beach International Airport", dropoffAddress: "1 A St, Miami", waypoints: ["2 B St, Miami"] });
  });
  it("lists places within the hours first, keeping the rest", () => {
    expect(byReach([{ id: 1, hoursNeeded: 9 }, { id: 2, hoursNeeded: 2 }, { id: 3 }], 4).map(r => r.id)).toEqual([2, 3, 1]);
    expect(byReach([{ id: 1, hoursNeeded: 9 }, { id: 2 }], undefined).map(r => r.id)).toEqual([1, 2]);
  });
});
