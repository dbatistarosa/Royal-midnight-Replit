import { describe, expect, it, vi } from "vitest";

vi.mock("@workspace/db", () => ({ db: {}, promoCodesTable: {}, bookingsTable: {} }));

import { normaliseCustomer } from "./promos";

describe("normaliseCustomer", () => {
  it("keeps the old userId-only call shape", () => {
    expect(normaliseCustomer(42)).toEqual({ userId: 42, email: null, phone: null });
    expect(normaliseCustomer(null)).toEqual({ userId: null, email: null, phone: null });
  });

  it("normalises guest email and phone", () => {
    expect(normaliseCustomer({ email: "  Ana@Example.COM ", phone: "+1 (305) 555-0123" })).toEqual({
      userId: null,
      email: "ana@example.com",
      phone: "+13055550123",
    });
  });

  it("ignores values that cannot identify anyone", () => {
    expect(normaliseCustomer({ email: "nope", phone: "12" })).toEqual({ userId: null, email: null, phone: null });
  });
});
