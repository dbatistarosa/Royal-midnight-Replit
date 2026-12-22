import { beforeEach, describe, expect, it, vi } from "vitest";

const down = () => { throw new Error("database unavailable"); };
vi.mock("@workspace/db", async () => ({
  ...(await import("@workspace/db/schema")),
  db: { select: down, update: down, insert: down, execute: down, transaction: down },
  WARNINGS_BEFORE_SUSPENSION: 3,
}));
vi.mock("./mailer.js", () => ({ sendReviewRequestEmail: down, sendComplianceLockoutAdmin: down, sendComplianceReminder: down }));

const jobs = await import("./cron-jobs.js");
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-12-21T13:00:00Z")); }); // a Monday

describe("a scheduled job that could not do its work", () => {
  it.each(["sendTripReminders", "runWeeklyPayoutIfNeeded", "runComplianceEnforcement", "sendReviewRequests", "checkDatabaseSize"] as const)(
    "%s reports the failure instead of finishing as a success", async (name) => {
      await expect(jobs[name]()).rejects.toThrow("database unavailable");
    });
});
