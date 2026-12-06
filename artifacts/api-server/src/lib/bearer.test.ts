import { describe, expect, it } from "vitest";
import { bearerSessionToken } from "./bearer.js";

const token = "a".repeat(64);

describe("bearerSessionToken", () => {
  it("returns a real session token", () => {
    expect(bearerSessionToken(`Bearer ${token}`)).toBe(token);
    expect(bearerSessionToken([`Bearer  ${token} `])).toBe(token);
  });

  it("ignores the values a null or missing client token produces", () => {
    for (const h of ["Bearer null", "Bearer undefined", "Bearer ", "Bearer", "", "Basic abc", `bearer ${token}`]) {
      expect(bearerSessionToken(h)).toBeNull();
    }
    expect(bearerSessionToken(undefined)).toBeNull();
    expect(bearerSessionToken(null)).toBeNull();
  });

  it("rejects values that are not 64 hex characters", () => {
    expect(bearerSessionToken(`Bearer ${token.slice(1)}`)).toBeNull();
    expect(bearerSessionToken(`Bearer ${"g".repeat(64)}`)).toBeNull();
  });
});
