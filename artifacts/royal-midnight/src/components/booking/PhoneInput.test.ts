import { describe, expect, it } from "vitest";
import { splitPhone, toE164 } from "./PhoneInput";

describe("PhoneInput helpers", () => {
  it("builds E.164 from country and national number", () => {
    expect(toE164("US", "(305) 555-0123")).toBe("+13055550123");
    expect(toE164("MX", "55 1234 5678")).toBe("+525512345678");
  });
  it("returns empty for an empty number", () => {
    expect(toE164("US", "")).toBe("");
  });
  it("splits a stored E.164 number back into country and digits", () => {
    expect(splitPhone("+525512345678")).toEqual({ country: "MX", national: "5512345678" });
  });
  it("falls back to US for legacy free-text numbers", () => {
    expect(splitPhone("(305) 555-0123")).toEqual({ country: "US", national: "3055550123" });
  });
});
