import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { drizzle } from "drizzle-orm/pg-proxy";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/** Runs the real queries; `answer` plays the database. */
const state = vi.hoisted(() => ({
  user: { userId: 5, role: "passenger" }, queries: [] as string[],
  answer: (_sql: string, _params: unknown[]): unknown[][] => [],
  attach: vi.fn(), retrieve: vi.fn(), notified: 0, inserted: 0,
}));
vi.mock("@workspace/db", async () => {
  const schema = await import("@workspace/db/schema");
  return { ...schema, db: drizzle(async (sql, params) => { state.queries.push(sql); return { rows: state.answer(sql, params) }; }, { schema }) };
});
vi.mock("../middleware/auth.js", () => {
  const signIn = (req: { currentUser?: unknown }, _s: unknown, n: () => void) => { req.currentUser = state.user; n(); };
  return { requireAuth: signIn, optionalAuth: signIn, requireDriver: signIn, requireAdmin: (_r: unknown, res: { status: (n: number) => { json: (b: unknown) => void } }, n: () => void) =>
    state.user.role === "admin" ? n() : res.status(403).json({ error: "Access denied" }) };
});
vi.mock("../lib/mailer.js", async (original) => ({ ...(await original<object>()), notifyNewSupportTicket: async () => { state.notified++; } }));

const { default: users } = await import("./users.js");
const { default: support } = await import("./support.js");
const { default: drivers } = await import("./drivers.js");
const { cardOwnerMatches } = await import("../lib/paymentOwner.js");
let server: http.Server;
let base = "";
beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { (req as unknown as { log: unknown }).log = { error() {}, warn() {}, info() {} }; next(); });
  server = app.use(users, support, drivers).listen(0);
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => { server.close(); });
beforeEach(() => { state.user = { userId: 5, role: "passenger" }; state.queries.length = 0; state.answer = () => []; });
const post = (path: string, body: unknown) => fetch(base + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

describe("linking a traveler", () => {
  it("is refused to customers, without saying whether the email has an account", async () => {
    const res = await post("/users/5/managed-travelers", { email: "victim@example.invalid" });
    expect(res.status).toBe(403);
    expect(state.queries).toEqual([]);
  });
  it("still works for the office", async () => {
    state.user = { userId: 1, role: "admin" };
    expect((await post("/users/5/managed-travelers", { email: "nobody@example.invalid" })).status).toBe(404);
  });
});

describe("matching a person by email", () => {
  it.each(["/drivers/3/public", "/drivers/by-user/5"])("%s only trusts a verified address", async (path) => {
    await fetch(base + path);
    const lookups = state.queries.filter((q) => q.includes('from "users"'));
    expect(lookups.length).toBeGreaterThan(0);
    for (const q of lookups) expect(q).toContain('"email_verified_at" is not null');
  });
});

describe("saving the card of a payment", () => {
  const intent = { metadata: { bookingId: "9" } };
  it("only for the owner of the booking it paid", () => {
    expect(cardOwnerMatches(intent, { id: 9, userId: 5 }, 5)).toBe(true);
    expect(cardOwnerMatches(intent, { id: 9, userId: 6 }, 5)).toBe(false);
    expect(cardOwnerMatches(intent, { id: 9, userId: null }, 5)).toBe(false);
    expect(cardOwnerMatches(intent, { id: 8, userId: 5 }, 5)).toBe(false);
    expect(cardOwnerMatches(intent, undefined, 5)).toBe(false);
  });
});

describe("the public support form", () => {
  it("stops accepting messages from someone flooding it", async () => {
    const codes: number[] = [];
    for (let i = 0; i < 6; i++) codes.push((await post("/support", { name: "" })).status);
    expect(codes).toEqual([400, 400, 400, 400, 400, 429]);
  });
});
