import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";

vi.mock("@workspace/db", async () => ({ ...(await import("@workspace/db/schema")), db: {} }));
vi.mock("../lib/rateLimit.js", async (original) => {
  const limiter = () => (_q: unknown, _s: unknown, n: () => void) => n();
  return { ...(await original<object>()), mapsLimiter: limiter, quoteLimiter: limiter };
});

const HOME = "100 Clematis St, West Palm Beach, Florida 33401, United States";
const CENTER = [-80.05, 26.71];
const { default: router } = await import("./autocomplete.js");
const realFetch = globalThis.fetch;
const asked: URL[] = [];
let route: { distance: number; duration: number } | null;
let server: http.Server;
let base = "";

beforeAll(async () => {
  server = express().use(express.json()).use(router).listen(0);
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => { server.close(); vi.unstubAllGlobals(); delete process.env.MAPBOX_ACCESS_TOKEN; });
beforeEach(() => {
  process.env.MAPBOX_ACCESS_TOKEN = "test";
  asked.length = 0;
  route = { distance: 1609.344 * 340, duration: 60 * 330 };
  vi.stubGlobal("fetch", async (input: string | URL, init?: RequestInit) => {
    const url = new URL(input);
    if (url.hostname === "127.0.0.1") return realFetch(input, init);
    asked.push(url);
    if (url.pathname.includes("searchbox")) return Response.json({ suggestions: [
      { name: "Far Grill", mapbox_id: "far", feature_type: "poi", address: "1 Lake St", full_address: "1 Lake St, Lakeland, Florida 33801, United States", distance: 236000 },
      { name: "Near Grill", mapbox_id: "near", feature_type: "poi", address: "2 Clematis St", full_address: "2 Clematis St, West Palm Beach, Florida 33401, United States", distance: 900 },
    ] });
    if (url.pathname.startsWith("/directions")) return Response.json(route ? { code: "Ok", routes: [route] } : { code: "NoRoute" });
    const text = decodeURIComponent(url.pathname.split("/").at(-1)!.replace(/\.json$/, ""));
    const center = text.includes("Lakeland") ? [-81.95, 28.04] : CENTER;
    return Response.json({ features: [{ id: text, place_name: text.includes(",") ? text : `${text}, Florida, United States`, text, center, place_type: ["address"] }] });
  });
});

type Row = { mainText?: string; code?: string; hoursNeeded?: number };
const search = async (params: Record<string, string>) =>
  (await (await fetch(`${base}/autocomplete?${new URLSearchParams(params)}`)).json()) as { airports: Row[]; suggestions: Row[] };
const proximityOf = (part: string) => asked.find((u) => u.pathname.includes(part) && u.searchParams.has("proximity"))?.searchParams.get("proximity");

it("looks for stops around the pickup", async () => {
  await search({ q: "grill", mode: "dropoff", from: HOME });
  expect(proximityOf("searchbox")).toBe("-80.05,26.71");
  expect(proximityOf("geocoding")).toBe("-80.05,26.71");
});
it("only offers addresses in Florida, where trips are sold", async () => {
  await search({ q: "restaurant row", mode: "dropoff", from: HOME });
  const typed = asked.filter((u) => u.pathname.includes("geocoding") && u.searchParams.has("autocomplete"));
  expect(typed.map((u) => u.searchParams.get("bbox"))).toEqual(["-87.7,24.4,-79.8,31.1"]);
});
it("looks around South Florida while there is no pickup", async () => {
  await search({ q: "grill", mode: "dropoff" });
  expect(proximityOf("searchbox")).toBe("-80.1,26.0");
});
it("says how many hours each place needs, there and back", async () => {
  const { suggestions, airports } = await search({ q: "grill", mode: "dropoff", from: HOME, to: HOME, hourly: "1" });
  const hours = (name: string) => suggestions.find((s) => s.mainText === name)?.hoursNeeded;
  expect(hours("Near Grill")).toBe(1);
  expect(hours("Far Grill")).toBeGreaterThan(8);
  expect(airports).toEqual([]);
  const tampa = (await search({ q: "TPA", mode: "dropoff", from: HOME, to: HOME, hourly: "1" })).airports[0];
  expect(tampa?.hoursNeeded).toBeGreaterThan(8);
});
it("does not mention hours on a trip sold by route", async () => {
  const { suggestions } = await search({ q: "grill", mode: "dropoff", from: HOME });
  expect(suggestions.every((s) => s.hoursNeeded === undefined)).toBe(true);
});

const measure = (body: unknown) => fetch(`${base}/hourly-route`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
it("measures the whole itinerary and the hours it needs", async () => {
  const res = await measure({ pickupAddress: HOME, dropoffAddress: HOME, waypoints: ["Far Grill, 1 Lake St, Lakeland, Florida 33801"] });
  expect(await res.json()).toEqual({ miles: 340, minutes: 330, hoursNeeded: 12, milesPerHour: 30 });
  expect(asked.at(-1)!.pathname.split(";")).toHaveLength(3);
});
it("does not guess when there is no road, and rejects a malformed trip", async () => {
  route = null;
  expect((await measure({ pickupAddress: HOME, dropoffAddress: HOME, waypoints: ["x, y"] })).status).toBe(422);
  expect((await measure({ pickupAddress: HOME, dropoffAddress: HOME, waypoints: [] })).status).toBe(400);
});
