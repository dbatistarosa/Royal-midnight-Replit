import { describe, it, expect, beforeAll } from "vitest";
import { signRegistrationClaim, verifyRegistrationClaim } from "./signedUrl";

beforeAll(() => {
  process.env.SESSION_SECRET = "registration-claim-test-secret-0123456789";
});

describe("registration upload claims (CN-006)", () => {
  it("accepts the claim issued for that exact path", () => {
    const path = "/objects/uploads/11111111-1111-1111-1111-111111111111";
    expect(verifyRegistrationClaim(path, signRegistrationClaim(path))).toBe(true);
  });

  it("rejects a claim issued for a different path", () => {
    const claim = signRegistrationClaim("/objects/uploads/aaaa");
    expect(verifyRegistrationClaim("/objects/uploads/bbbb", claim)).toBe(false);
  });

  it("rejects missing, malformed and expired claims", () => {
    const path = "/objects/uploads/cccc";
    expect(verifyRegistrationClaim(path, undefined)).toBe(false);
    expect(verifyRegistrationClaim(path, "garbage")).toBe(false);
    const [, sig] = signRegistrationClaim(path).split(".");
    expect(verifyRegistrationClaim(path, `1.${sig}`)).toBe(false);
  });
});
