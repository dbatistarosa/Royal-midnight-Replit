import { describe, expect, it } from "vitest";
import { drivingSummary, endsAtPickup, tripEnd } from "./itinerary";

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
