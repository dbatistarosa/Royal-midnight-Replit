import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ fail: false, sql: [] as string[], mails: new Map<string, { to: unknown; subject: string }>() }));
vi.mock("@workspace/db", () => ({ db: { execute: async (q: { queryChunks: Array<{ value?: string[] }> }) => { state.sql.push(q.queryChunks.map((c) => c.value?.join("") ?? "?").join("")); return { rows: [] }; } } }));
const job = vi.hoisted(() => async () => { if (state.fail) throw new Error("payroll query failed"); });
vi.mock("../lib/cron-jobs.js", () => ({ sendTripReminders: job, runWeeklyPayoutIfNeeded: job, runComplianceEnforcement: job, sendReviewRequests: job, checkDatabaseSize: job }));
vi.mock("../lib/dailyCleanup.js", () => ({ cleanUpOldData: job, remindUnansweredTickets: job }));
vi.mock("../lib/bookingJobs.js", () => ({ drainBookingJobs: job }));
vi.mock("../lib/social-scheduler.js", () => ({ publishDueSocialPosts: job }));
let scope = "";
vi.mock("../lib/mailOutbox.js", () => ({
  drainMailOutbox: job,
  withMailScope: async (key: string, fn: () => Promise<unknown>) => { scope = key; return fn(); },
  enqueueMail: async (to: unknown, subject: string) => { if (!state.mails.has(scope)) state.mails.set(scope, { to, subject }); },
}));

const { default: router } = await import("./cron.js");
let server: http.Server;
let url = "";
beforeAll(async () => {
  process.env.CRON_SECRET = "test-secret";
  server = express().use(router).listen(0);
  await new Promise((r) => server.once("listening", r));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/cron/weekly-payouts`;
});
afterAll(() => { server.close(); });
beforeEach(() => { state.fail = false; state.sql.length = 0; state.mails.clear(); });
const run = () => fetch(url, { headers: { authorization: "Bearer test-secret" } });

it("records a failed job and warns the office once a day", async () => {
  state.fail = true;
  expect((await run()).status).toBe(500);
  expect((await run()).status).toBe(500);
  expect(state.sql.some((q) => q.includes("status='failed'"))).toBe(true);
  expect([...state.mails.values()].map((m) => m.subject)).toEqual(["Scheduled job failed: weekly-payouts"]);
});
it("sends nothing when the job works", async () => {
  expect((await run()).status).toBe(200);
  expect(state.mails.size).toBe(0);
});
