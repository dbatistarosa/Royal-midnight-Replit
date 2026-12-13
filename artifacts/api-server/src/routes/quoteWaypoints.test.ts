import { describe, it, expect, vi } from "vitest";

vi.mock("@workspace/db", () => ({ db: {}, pricingRulesTable: {}, settingsTable: {} }));

const { readQuoteExtensions, MAX_WAYPOINTS } = await import("./quote.js");

describe("readQuoteExtensions waypoint cap (third audit CN-003)", () => {
  it("accepts up to MAX_WAYPOINTS stops", () => {
    const stops = Array.from({ length: MAX_WAYPOINTS }, (_, i) => `Stop ${i}`);
    const ext = readQuoteExtensions({ waypoints: stops });
    expect(ext.invalid).toBeUndefined();
    expect(ext.waypoints).toHaveLength(MAX_WAYPOINTS);
  });
  it("refuses more than MAX_WAYPOINTS stops instead of geocoding them", () => {
    const stops = Array.from({ length: MAX_WAYPOINTS + 1 }, (_, i) => `Stop ${i}`);
    const ext = readQuoteExtensions({ waypoints: stops });
    expect(ext.invalid).toMatch(/at most/);
    expect(ext.waypoints).toEqual([]);
  });
  it("refuses an oversized stop and the JSON-string form too", () => {
    expect(readQuoteExtensions({ waypoints: ["x".repeat(301)] }).invalid).toBeDefined();
    const many = JSON.stringify(Array.from({ length: 50 }, () => "a"));
    expect(readQuoteExtensions({ waypoints: many }).invalid).toBeDefined();
  });
});
