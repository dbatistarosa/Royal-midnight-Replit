import { describe, expect, it } from "vitest";
import { hoursForTrip, hoursToVisit } from "./hourlyReach";

const WEST_PALM: [number, number] = [-80.0534, 26.7153];
const LAKELAND: [number, number] = [-81.9498, 28.0395];
const BOCA: [number, number] = [-80.0831, 26.3683];

describe("hours a trip needs", () => {
  it("covers the miles of the whole trip, at 30 an hour", () => {
    expect(hoursForTrip(120, 150)).toBe(4);
    expect(hoursForTrip(120.1, 150)).toBe(5);
  });
  it("covers the driving time when that is what runs out first", () => {
    expect(hoursForTrip(60, 190)).toBe(4);
  });
});

describe("hours a suggested place would need", () => {
  it("counts the way there and back, not only the way there", () => {
    const there = hoursToVisit(WEST_PALM, LAKELAND, null);
    const andBack = hoursToVisit(WEST_PALM, LAKELAND, WEST_PALM);
    expect(there).toBeGreaterThan(4);
    expect(andBack).toBeGreaterThan(there + 4);
  });
  it("leaves nearby places within a short booking", () => {
    expect(hoursToVisit(WEST_PALM, BOCA, WEST_PALM)).toBeLessThanOrEqual(3);
  });
  it("needs less when the trip ends near the place", () => {
    expect(hoursToVisit(WEST_PALM, LAKELAND, LAKELAND)).toBe(hoursToVisit(WEST_PALM, LAKELAND, null));
  });
});
