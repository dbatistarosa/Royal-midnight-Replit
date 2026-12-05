import { describe, it, expect } from "vitest";
import { evaluateCompliance, COMPLIANCE_WARNING_DAYS } from "./compliance";

const today = "2026-12-05";
const byLabel = (driver: Parameters<typeof evaluateCompliance>[0]) =>
  Object.fromEntries(evaluateCompliance(driver, today).map(d => [d.label, d]));

describe("evaluateCompliance", () => {
  it("marks a document past its date as expired", () => {
    const r = byLabel({ insuranceExpiry: "2026-10-26" });
    expect(r["Insurance"].state).toBe("expired");
    expect(r["Insurance"].daysRemaining).toBe(-40);
  });

  it("treats a document expiring today as expired, matching the hold-release rule", () => {
    expect(byLabel({ regExpiry: today })["Vehicle Registration"].state).toBe("expired");
  });

  it("warns from 30 days out and not before", () => {
    expect(byLabel({ licenseExpiry: "2027-01-04" })["Driver License"]).toMatchObject({ state: "expiring", daysRemaining: COMPLIANCE_WARNING_DAYS });
    expect(byLabel({ licenseExpiry: "2026-12-06" })["Driver License"]).toMatchObject({ state: "expiring", daysRemaining: 1 });
    expect(byLabel({ licenseExpiry: "2027-01-05" })["Driver License"].state).toBe("ok");
  });

  it("checks all three documents independently", () => {
    const r = byLabel({ licenseExpiry: "2028-03-25", regExpiry: "2026-12-20", insuranceExpiry: "2026-11-25" });
    expect(r["Driver License"].state).toBe("ok");
    expect(r["Vehicle Registration"].state).toBe("expiring");
    expect(r["Insurance"].state).toBe("expired");
  });

  it("skips missing or unreadable dates instead of holding the driver", () => {
    expect(evaluateCompliance({ licenseExpiry: null, regExpiry: "", insuranceExpiry: "soon" }, today)).toEqual([]);
  });
});
