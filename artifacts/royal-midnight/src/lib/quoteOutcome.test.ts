import { describe, expect, it } from "vitest";
import { readQuotes } from "./quoteOutcome";

const quote = { vehicleClass: "business", baseFare: 20, distanceCharge: 5, subtotal: 25, estimatedPrice: 25, totalWithTax: 27.82, estimatedDistance: 10, estimatedDuration: 20 };
const ok = { status: "fulfilled", value: quote } as const;
const fail = (data: unknown) => ({ status: "rejected", reason: Object.assign(new Error("HTTP 409 Conflict: raw"), { data }) }) as const;
const busy = fail({ code: "FLEET_CAPACITY_UNAVAILABLE", error: "No chauffeur", estimate: { ...quote, vehicleClass: "suv", totalWithTax: 312.4 } });

describe("readQuotes", () => {
  it("sells what is available and offers the rest on request", () => {
    const r = readQuotes(["business", "suv"], [ok, busy]);
    expect(r.quotes.business?.totalWithTax).toBe(27.82);
    expect(r.quotes.suv).toBeNull();
    expect(r.onRequest.suv?.totalWithTax).toBe(312.4);
    expect(r.onRequest.business).toBeUndefined();
    expect(r.problem).toBeNull();
  });

  it("lets the customer continue when every class is on request", () => {
    expect(readQuotes(["suv"], [busy]).problem).toBeNull();
  });

  it("explains in the server's words, without the HTTP prefix, when nothing can be offered", () => {
    expect(readQuotes(["business"], [fail({ code: "DISTANCE_LIMIT", error: "This trip is about 1231 miles." })]).problem).toEqual({
      code: "DISTANCE_LIMIT", message: "This trip is about 1231 miles.",
    });
    expect(readQuotes(["business"], [{ status: "rejected", reason: new TypeError("Failed to fetch") }]).problem?.message).toBe(
      "We could not get a price right now. Please try again.",
    );
  });

  it("does not offer a request without a price to show", () => {
    const r = readQuotes(["suv"], [fail({ code: "FLEET_CAPACITY_UNAVAILABLE", error: "No chauffeur" })]);
    expect(r.onRequest.suv).toBeUndefined();
    expect(r.problem?.code).toBe("FLEET_CAPACITY_UNAVAILABLE");
  });
});
