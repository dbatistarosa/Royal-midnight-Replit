import { beforeEach, expect, it, vi } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";

const state = vi.hoisted(() => ({ sql: [] as string[], failOn: "", tickets: [] as unknown[], mails: [] as Array<{ subject: string; html: string }>, scope: "" }));
vi.mock("@workspace/db", () => ({ db: { execute: async (q: never) => {
  const { sql } = new PgDialect().sqlToQuery(q);
  state.sql.push(sql);
  if (state.failOn && sql.includes(state.failOn)) throw new Error("locked");
  return { rows: sql.includes("support_tickets") ? state.tickets : [] };
} } }));
vi.mock("./mailOutbox.js", () => ({
  withMailScope: async (key: string, work: () => Promise<unknown>) => { state.scope = key; return work(); },
  enqueueMail: async (_to: unknown, subject: string, html: string) => { state.mails.push({ subject, html }); },
}));
const { cleanUpOldData, remindUnansweredTickets } = await import("./dailyCleanup.js");
beforeEach(() => Object.assign(state, { sql: [], failOn: "", tickets: [], mails: [], scope: "" }));

it("removes only expired sessions, old positions and the text of delivered emails", async () => {
  await cleanUpOldData();
  const [sessions, positions, mail] = state.sql;
  expect(sessions).toMatch(/DELETE FROM sessions WHERE expires_at < now\(\)/);
  expect(positions).toMatch(/DELETE FROM driver_locations WHERE recorded_at < now\(\) - interval '90 days'/);
  expect(positions).toContain("booking_id IS NULL");
  expect(mail).toMatch(/UPDATE mail_outbox SET html=''/);
  expect(mail).toContain("status='sent'");
  expect(mail).toContain("interval '7 days'");
});
it("finishes the other steps when one fails, and still reports it", async () => {
  state.failOn = "driver_locations";
  await expect(cleanUpOldData()).rejects.toThrow("locked");
  expect(state.sql.some((q) => q.includes("mail_outbox"))).toBe(true);
});
it("lists tickets nobody answered in 24 hours in one email a day", async () => {
  state.tickets = [{ id: 4, name: "Ana <b>", subject: "Refund", created_at: "2026-12-20T10:00:00Z" }];
  await remindUnansweredTickets();
  expect(state.sql[0]).toContain("status='open'");
  expect(state.sql[0]).toContain("interval '24 hours'");
  expect(state.mails).toHaveLength(1);
  expect(state.mails[0]!.html).toContain("Ana &lt;b&gt;");
  expect(state.scope).toMatch(/^tickets-waiting:\d{4}-\d\d-\d\d$/);
});
it("sends nothing when every ticket was answered", async () => {
  await remindUnansweredTickets();
  expect(state.mails).toEqual([]);
});
