import { describe, it, expect } from "vitest";
import crypto from "crypto";
import { hashPassword, verifyPassword, isValidHash, isLegacyHash } from "./hash";

describe("hashPassword / verifyPassword", () => {
  it("round-trips a password through bcrypt", async () => {
    const hash = await hashPassword("correct-horse-battery-staple");
    expect(await verifyPassword("correct-horse-battery-staple", hash)).toBe(true);
  });

  it("rejects the wrong password", async () => {
    const hash = await hashPassword("correct-horse-battery-staple");
    expect(await verifyPassword("wrong-password", hash)).toBe(false);
  });

  it("still verifies legacy SHA256 hashes so existing users can log in", async () => {
    // Mirrors hash.ts's own OLD_SALT constant so this test breaks loudly if
    // that legacy fallback is ever changed/removed.
    const legacyHash = crypto.createHash("sha256").update("legacy-password" + "royal_midnight_salt").digest("hex");
    expect(await verifyPassword("legacy-password", legacyHash)).toBe(true);
    expect(await verifyPassword("wrong-password", legacyHash)).toBe(false);
  });
});

describe("isLegacyHash", () => {
  it("flags a SHA-256 hex digest so the login handler can upgrade it", async () => {
    const legacyHash = crypto.createHash("sha256").update("x" + "royal_midnight_salt").digest("hex");
    expect(isLegacyHash(legacyHash)).toBe(true);
  });

  it("does not flag a bcrypt hash", async () => {
    expect(isLegacyHash(await hashPassword("anything"))).toBe(false);
  });

  it("does not flag a 64-char value that is not lowercase hex", async () => {
    expect(isLegacyHash("Z".repeat(64))).toBe(false);
  });
});

describe("isValidHash", () => {
  it("accepts a real bcrypt hash", async () => {
    expect(isValidHash(await hashPassword("anything"))).toBe(true);
  });

  it("rejects an obviously short value", async () => {
    expect(isValidHash("short")).toBe(false);
  });
});

describe("isValidHash", () => {
  it("recognises a bcrypt hash this codebase produced", async () => {
    expect(isValidHash(await hashPassword("correct horse battery staple"))).toBe(true);
  });

  it("recognises the deprecated SHA-256 scheme still accepted at login", async () => {
    expect(isValidHash("a".repeat(64))).toBe(true);
  });

  it("rejects values that are merely long", async () => {
    // The old check was `value.length > 20`, which passed all of these — and the
    // startup repair loop then hashed them AS the password, locking the account
    // out permanently.
    expect(isValidHash("this is not a hash at all")).toBe(false);
    expect(isValidHash("$2b$12$tooshort")).toBe(false);
    expect(isValidHash("a".repeat(63))).toBe(false);
    expect(isValidHash("a".repeat(65))).toBe(false);
  });
});
