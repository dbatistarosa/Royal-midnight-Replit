import { describe, expect, it } from "vitest";
import { emailMatches } from "./guestAccess.js";

const booking = { passengerEmail: "Ana@Example.com" };

describe("emailMatches", () => {
  it("accepts the booking email regardless of case and spaces", () => {
    expect(emailMatches(booking, " ana@example.com ")).toBe(true);
  });
  it("rejects a different email", () => {
    expect(emailMatches(booking, "ana@example.co")).toBe(false);
    expect(emailMatches(booking, "attacker@example.com")).toBe(false);
  });
  it("rejects missing or non-string input", () => {
    expect(emailMatches(booking, "")).toBe(false);
    expect(emailMatches(booking, undefined)).toBe(false);
    expect(emailMatches(booking, ["ana@example.com"])).toBe(false);
    expect(emailMatches({ passengerEmail: "" }, "")).toBe(false);
  });
});
