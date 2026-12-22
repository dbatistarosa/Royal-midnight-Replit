import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ asked: [] as Array<Record<string, unknown>>, fail: "" }));
vi.mock("@workspace/db", async () => ({
  ...(await import("@workspace/db/schema")),
  db: { select: () => ({ from: () => ({ where: async () => [{ vehicleClass: "business" }, { vehicleClass: "suv" }, { vehicleClass: null }] }) }) },
}));
vi.mock("../lib/rateLimit.js", async (original) => ({
  ...(await original<object>()),
  quoteLimiter: () => (_q: unknown, _s: unknown, n: () => void) => n(),
}));
vi.mock("./quote.js", () => ({
  computeQuote: async (input: Record<string, unknown>) => {
    state.asked.push(input);
    if (state.fail && String(input["dropoffAddress"]).includes(state.fail)) return { ok: false, status: 422, body: {} };
    return { ok: true, quote: { totalWithTax: input["vehicleClass"] === "suv" ? 150.5 : 88.74, estimatedDistance: 27.3, estimatedDuration: 41 } };
  },
}));

const { default: router, POPULAR_ROUTES } = await import("./popularRoutes.js");
let server: http.Server;
let url = "";
beforeAll(async () => {
  server = express().use(router).listen(0);
  await new Promise((r) => server.once("listening", r));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/popular-routes`;
});
afterAll(() => { server.close(); });
beforeEach(() => { state.asked = []; state.fail = ""; });

it("prices six airport routes with the same engine that charges the customer", async () => {
  const res = await fetch(url);
  const body = await res.json() as Array<Record<string, unknown>>;
  expect(POPULAR_ROUTES).toHaveLength(6);
  expect(body).toHaveLength(6);
  expect(body[0]).toMatchObject({ airport: "FLL", to: "South Beach", miles: 27.3, minutes: 41, totals: { business: 88.74, suv: 150.5 } });
  expect(state.asked.every((q) => q["skipLeadTimeCheck"] === true && !q["userId"])).toBe(true);
  expect(res.headers.get("cache-control")).toContain("s-maxage=3600");
});

it("leaves out a route it cannot price and does not keep that answer", async () => {
  state.fail = "Brickell";
  const res = await fetch(url);
  const body = await res.json() as Array<{ to: string }>;
  expect(body.map((r) => r.to)).not.toContain("Brickell");
  expect(body).toHaveLength(5);
  expect(res.headers.get("cache-control")).toBe("no-store");
});
