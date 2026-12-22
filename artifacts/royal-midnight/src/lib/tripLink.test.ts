import { describe, expect, it } from "vitest";
import { readTripLink } from "./tripLink";

const now = new Date("2026-12-22T17:00:00Z");
const read = (q: string) => readTripLink(new URLSearchParams(q), now);

describe("readTripLink", () => {
  it("carries the whole trip from the home page form", () => {
    const trip = read("pickup=FLL&dropoff=1+Lincoln+Rd&date=2026-12-24&time=09:30&passengers=3");
    expect(trip).toMatchObject({ pickup: "FLL", dropoff: "1 Lincoln Rd", time: "09:30", passengers: 3, complete: true });
    expect([trip.date!.getFullYear(), trip.date!.getMonth(), trip.date!.getDate()]).toEqual([2026, 11, 24]);
  });
  it("does not ask for prices when something is missing", () => {
    expect(read("pickup=FLL&dropoff=Miami&passengers=1").complete).toBe(false);
    expect(read("pickup=FLL&date=2026-12-24&time=09:30").complete).toBe(false);
  });
  it("ignores values the form would not accept", () => {
    const trip = read("pickup=FLL&dropoff=Miami&date=2026-02-31&time=99:99&passengers=40");
    expect(trip).toMatchObject({ date: undefined, time: "12:00", passengers: 1, complete: false });
    expect(read("pickup=FLL&dropoff=Miami&date=2026-12-01&time=09:30").date).toBeUndefined();
  });
});
