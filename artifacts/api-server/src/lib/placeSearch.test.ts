import { describe, expect, it } from "vitest";
import { mapPlaceSuggestions, sanitizeSessionToken } from "./placeSearch";

describe("mapPlaceSuggestions", () => {
  it("puts the business name in front of its full street address", () => {
    const rows = mapPlaceSuggestions([
      {
        name: "Hilton West Palm Beach",
        mapbox_id: "abc",
        feature_type: "poi",
        address: "600 Okeechobee Blvd",
        full_address: "600 Okeechobee Blvd, West Palm Beach, Florida 33401, United States",
      },
    ]);
    expect(rows).toEqual([
      {
        placeId: "abc",
        text: "Hilton West Palm Beach, 600 Okeechobee Blvd, West Palm Beach, Florida 33401, United States",
        mainText: "Hilton West Palm Beach",
        secondaryText: "600 Okeechobee Blvd, West Palm Beach, Florida 33401",
        kind: "place",
      },
    ]);
  });

  it("drops places without a street address and non-POI rows", () => {
    expect(
      mapPlaceSuggestions([
        { name: "Somewhere", feature_type: "poi", full_address: "Miami, Florida, United States" },
        { name: "Miami", feature_type: "place", address: "x", full_address: "Miami, Florida" },
        { name: "", feature_type: "poi", address: "1 Main St", full_address: "1 Main St, Miami" },
      ]),
    ).toEqual([]);
  });

  it("does not repeat the name when the address already starts with it", () => {
    const [row] = mapPlaceSuggestions([
      { name: "1 Hotel", feature_type: "poi", address: "2341 Collins Ave", full_address: "1 Hotel, 2341 Collins Ave, Miami Beach, Florida" },
    ]);
    expect(row?.text).toBe("1 Hotel, 2341 Collins Ave, Miami Beach, Florida");
  });

  it("handles a missing list", () => {
    expect(mapPlaceSuggestions(undefined)).toEqual([]);
  });
});

describe("sanitizeSessionToken", () => {
  it("accepts a UUID and rejects anything else", () => {
    expect(sanitizeSessionToken("3F2504E0-4F89-41D3-9A0C-0305E82C3301")).toBe("3f2504e0-4f89-41d3-9a0c-0305e82c3301");
    expect(sanitizeSessionToken("abc&access_token=x")).toBeNull();
    expect(sanitizeSessionToken(undefined)).toBeNull();
    expect(sanitizeSessionToken(["a"])).toBeNull();
  });
});
