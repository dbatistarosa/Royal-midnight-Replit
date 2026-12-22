import { afterEach, describe, expect, it } from "vitest";
import {
  floridaCalendarDate,
  floridaInputToIso,
  floridaToday,
  floridaWallTimeToIso,
  formatFlorida,
  isoToFloridaInput,
} from "./floridaTime";

const originalTz = process.env.TZ;
afterEach(() => {
  process.env.TZ = originalTz;
});

// Node re-reads process.env.TZ on assignment, so each case really runs with the
// device clock in another zone, which is what a traveller booking from home has.
describe.each(["America/New_York", "America/Los_Angeles", "America/Chicago", "Europe/Madrid", "Asia/Tokyo"])(
  "Florida pickup time from a device in %s",
  (tz) => {
    const inZone = <T,>(fn: () => T): T => {
      process.env.TZ = tz;
      return fn();
    };

    it("reads 15:00 as 15:00 in Florida, summer and winter", () => {
      expect(inZone(() => floridaWallTimeToIso("2026-07-10", "15:00"))).toBe("2026-07-10T19:00:00.000Z");
      expect(inZone(() => floridaWallTimeToIso("2026-12-10", "15:00"))).toBe("2026-12-10T20:00:00.000Z");
    });

    it("is right on both sides of each clock change", () => {
      // Spring forward 2026-03-08 02:00, fall back 2026-11-01 02:00.
      expect(inZone(() => floridaWallTimeToIso("2026-03-08", "01:30"))).toBe("2026-03-08T06:30:00.000Z");
      expect(inZone(() => floridaWallTimeToIso("2026-03-08", "03:30"))).toBe("2026-03-08T07:30:00.000Z");
      expect(inZone(() => floridaWallTimeToIso("2026-11-01", "00:30"))).toBe("2026-11-01T04:30:00.000Z");
      expect(inZone(() => floridaWallTimeToIso("2026-11-01", "03:00"))).toBe("2026-11-01T08:00:00.000Z");
    });

    it("moves a time the clock skips forward instead of failing", () => {
      expect(inZone(() => floridaWallTimeToIso("2026-03-08", "02:30"))).toBe("2026-03-08T07:30:00.000Z");
    });

    it("round-trips the edit form without moving the ride", () => {
      for (const iso of ["2026-07-10T19:00:00.000Z", "2026-12-11T04:15:00.000Z", "2026-03-08T07:30:00.000Z"]) {
        expect(inZone(() => floridaInputToIso(isoToFloridaInput(iso)))).toBe(iso);
      }
      expect(inZone(() => isoToFloridaInput("2026-07-11T03:05:00.000Z"))).toBe("2026-07-10T23:05");
    });

    it("displays the Florida day and hour", () => {
      expect(inZone(() => formatFlorida("2026-07-11T03:05:00.000Z", "EEE, MMM d, yyyy h:mm a"))).toBe(
        "Fri, Jul 10, 2026 11:05 PM",
      );
    });

    it("offers today's Florida date in the calendar", () => {
      const now = new Date("2026-07-11T03:05:00.000Z");
      const today = inZone(() => {
        const d = floridaToday(now);
        return [d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours()];
      });
      expect(today).toEqual([2026, 7, 10, 0]);
      expect(inZone(() => floridaCalendarDate(floridaToday(now)))).toBe("2026-07-10");
    });
  },
);

describe("invalid input", () => {
  it.each([["", ""], ["2026-07-10", ""], ["2026-13-40", "10:00"], ["2026-07-10", "25:00"], ["nope", "10:00"]])(
    "rejects %j %j",
    (date, time) => expect(floridaWallTimeToIso(date, time)).toBeNull(),
  );
  it("does not throw on a bad datetime-local value", () => expect(floridaInputToIso("")).toBeNull());
  it("shows a dash rather than crashing on an unreadable date", () => expect(formatFlorida("nope", "MMM d")).toBe("—"));
});
