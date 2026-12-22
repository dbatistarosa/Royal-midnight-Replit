import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const spy = vi.hoisted(() => ({ saved: [] as Array<Record<string, unknown>>, mails: [] as Array<{ to: unknown; subject: string; html: string }>, failSave: false, failMail: false }));

vi.mock("@workspace/db", () => {
  const save = {
    update: () => ({ set: () => ({ where: async () => undefined }) }),
    insert: () => ({ values: (v: Record<string, unknown>) => ({ onConflictDoUpdate: () => ({ returning: async () => {
      if (spy.failSave) throw new Error("db down");
      spy.saved.push(v);
      return [{ id: 7 }];
    } }) }) }),
  };
  return { db: { ...save, execute: async () => ({ rows: [
    { id: 1, lead_key: "request-abc", name: "A" }, { id: 2, lead_key: "abc", name: "B" },
  ] }) }, bookingLeadsTable: { leadKey: "lead_key", id: "id" } };
});
vi.mock("drizzle-orm", async (original) => ({ ...(await original<typeof import("drizzle-orm")>()), eq: () => ({}) }));
vi.mock("../middleware/auth.js", () => {
  const next = (_q: unknown, _s: unknown, n: () => void) => n();
  return { optionalAuth: next, requireAdmin: next };
});
vi.mock("../lib/rateLimit.js", () => {
  const limiter = () => (_q: unknown, _s: unknown, n: () => void) => n();
  return { leadLimiter: limiter, vehicleRequestLimiter: limiter };
});
vi.mock("../lib/mailOutbox.js", () => ({
  withMailScope: async (_k: string, fn: () => Promise<unknown>) => fn(),
  enqueueMail: async (to: unknown, subject: string, html: string) => {
    if (spy.failMail) throw new Error("outbox down");
    spy.mails.push({ to, subject, html });
  },
}));

const { default: router } = await import("./leads.js");
let server: http.Server;
let base = "";
beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { (req as unknown as { log: unknown }).log = { error: () => {} }; next(); });
  app.use(router);
  server = app.listen(0);
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => { server.close(); });
beforeEach(() => { spy.saved = []; spy.mails = []; spy.failSave = false; spy.failMail = false; });

const request = {
  leadKey: "11111111-2222-3333-4444-555555555555", name: "Ana <b>Ruiz</b>", email: "ANA@example.com", phone: "+13055550123", phoneCountry: "US",
  pickupAddress: "MIA", dropoffAddress: "Brickell", pickupAt: "2026-07-10T19:00:00.000Z",
  vehicleClass: "suv", passengers: 5, luggage: 4, charterMode: "route", quotedTotal: 312.4,
};
const post = (path: string, body: unknown) =>
  fetch(base + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

describe("POST /vehicle-requests", () => {
  it("saves the request and tells the office, on a Florida clock", async () => {
    expect((await post("/vehicle-requests", request)).status).toBe(201);
    expect(spy.saved).toEqual([expect.objectContaining({ leadKey: `request-${request.leadKey}`, email: "ana@example.com", vehicleClass: "suv", quotedTotal: "312.40" })]);
    expect(spy.mails).toHaveLength(1);
    expect(spy.mails[0]!.html).toContain("3:00 PM");
    expect(spy.mails[0]!.html).toContain("$312.40");
    expect(spy.mails[0]!.html).not.toContain("<b>Ruiz</b>");
  });

  it("needs a trip to source, not just contact details", async () => {
    const { pickupAt: _omit, ...noTime } = request;
    expect((await post("/vehicle-requests", noTime)).status).toBe(400);
    expect((await post("/vehicle-requests", { ...request, phone: "12345" })).status).toBe(400);
    expect(spy.saved).toEqual([]);
  });

  it("never claims success when the request was not saved", async () => {
    spy.failSave = true;
    expect((await post("/vehicle-requests", request)).status).toBe(500);
    expect(spy.mails).toEqual([]);
  });

  it("keeps a saved request when only the email fails", async () => {
    spy.failMail = true;
    expect((await post("/vehicle-requests", request)).status).toBe(201);
  });

  it("leaves ordinary checkout leads silent", async () => {
    expect((await post("/leads", request)).status).toBe(201);
    expect(spy.saved[0]).toMatchObject({ leadKey: request.leadKey });
    expect(spy.mails).toEqual([]);
  });
});

it("marks vehicle requests in the admin list", async () => {
  const list = (await (await fetch(`${base}/admin/leads`)).json()) as Array<{ id: number; isRequest: boolean }>;
  expect(list.map((l) => [l.id, l.isRequest])).toEqual([[1, true], [2, false]]);
});
