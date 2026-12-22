import { describe, it, expect } from "vitest";
import { hashSessionToken, generateSessionToken, sessionExpiry, sessionTtlMs } from "./session.js";

describe("session tokens", () => {
  it("generates 64 hex characters — the same shape as the plaintext tokens it replaces, so no column change is needed", () => {
    const token = generateSessionToken();
    expect(token).toMatch(/^[0-9a-f]{64}$/);
    expect(hashSessionToken(token)).toMatch(/^[0-9a-f]{64}$/);
  });

  it("does not generate the same token twice", () => {
    const seen = new Set(Array.from({ length: 200 }, () => generateSessionToken()));
    expect(seen.size).toBe(200);
  });

  it("hashes deterministically, so a token still resolves its own session", () => {
    const token = generateSessionToken();
    expect(hashSessionToken(token)).toBe(hashSessionToken(token));
  });

  it("never stores the token itself — a database read must not yield a usable session", () => {
    const token = generateSessionToken();
    expect(hashSessionToken(token)).not.toBe(token);
  });

  it("gives different hashes for different tokens", () => {
    expect(hashSessionToken("a")).not.toBe(hashSessionToken("b"));
  });
});

describe("how long a session lasts", () => {
  const HOUR = 3_600_000;
  it("is 12 hours for the office and 30 days for everyone else", () => {
    expect(sessionTtlMs("admin")).toBe(12 * HOUR);
    for (const role of ["passenger", "driver", "corporate"]) expect(sessionTtlMs(role)).toBe(30 * 24 * HOUR);
  });
  it("applies the office limit to sessions issued before it, or before a promotion", () => {
    const createdAt = new Date("2026-12-01T00:00:00Z");
    const expiresAt = new Date("2026-12-31T00:00:00Z");
    expect(sessionExpiry({ role: "admin", createdAt, expiresAt })).toEqual(new Date("2026-12-01T12:00:00Z"));
    expect(sessionExpiry({ role: "driver", createdAt, expiresAt })).toEqual(expiresAt);
  });
});
