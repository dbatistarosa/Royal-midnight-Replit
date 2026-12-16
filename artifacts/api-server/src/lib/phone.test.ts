import { describe, expect, it } from "vitest";
import { normalizePhone } from "./phone.js";

describe("normalizePhone", () => {
  it("normalises a US number typed in national format", () => {
    expect(normalizePhone("(305) 555-0123", "US")).toBe("+13055550123");
  });
  it("accepts a number already in E.164 without a country", () => {
    expect(normalizePhone("+18095550123")).toBe("+18095550123");
  });
  it("uses the selected country's calling code", () => {
    expect(normalizePhone("809 555 0123", "DO")).toBe("+18095550123");
    expect(normalizePhone("07911 123456", "GB")).toBe("+447911123456");
  });
  it("rejects junk and numbers that are too short", () => {
    expect(normalizePhone("1234", "US")).toBeNull();
    expect(normalizePhone("abc", "US")).toBeNull();
    expect(normalizePhone("0000000000", "US")).toBeNull();
  });
});
