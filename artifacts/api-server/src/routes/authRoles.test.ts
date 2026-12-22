import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { drizzle } from "drizzle-orm/pg-proxy";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ queries: [] as string[] }));
vi.mock("@workspace/db", async () => {
  const schema = await import("@workspace/db/schema");
  return { ...schema, db: drizzle(async (sql) => { state.queries.push(sql); return { rows: [] }; }, { schema }) };
});
const { default: auth } = await import("./auth.js");
let server: http.Server;
let base = "";
beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { (req as unknown as { log: unknown }).log = { error() {}, warn() {}, info() {} }; next(); });
  server = app.use(auth).listen(0);
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => { server.close(); });
beforeEach(() => { state.queries.length = 0; });

it.each(["driver", "admin", "corporate"])("open registration does not create a %s", async (role) => {
  const res = await fetch(base + "/auth/register", { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "Test", email: "a@example.invalid", password: "Str0ng-Passw0rd!", role }) });
  expect(res.status).toBe(400);
  expect(state.queries).toEqual([]);
});
