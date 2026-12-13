import { describe, it, expect } from "vitest";
import { scrubErrorText, scrubbedErrSerializer, scrubLoggedPath } from "./scrubError.js";

describe("scrubErrorText", () => {
  it("removes drizzle bound parameters but keeps the query", () => {
    const msg = 'Failed query: select * from users where email = $1\nparams: alice@example.com';
    const out = scrubErrorText(msg);
    expect(out).toContain("select * from users");
    expect(out).not.toContain("alice@example.com");
  });
  it("leaves ordinary messages alone", () => {
    expect(scrubErrorText("boom")).toBe("boom");
  });
});

describe("scrubbedErrSerializer", () => {
  it("scrubs message, stack and params", () => {
    const e = Object.assign(new Error("Failed query: x\nparams: 555-0100"), { params: ["555-0100"] });
    const out = scrubbedErrSerializer(e) as Record<string, unknown>;
    expect(JSON.stringify(out)).not.toContain("555-0100");
  });
});

describe("scrubLoggedPath", () => {
  it("masks the tracking token", () => {
    expect(scrubLoggedPath("/api/bookings/track/abc123")).toBe("/api/bookings/track/[redacted]");
    expect(scrubLoggedPath("/api/bookings/12")).toBe("/api/bookings/12");
  });
});
