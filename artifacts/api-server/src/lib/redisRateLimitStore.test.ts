import { expect, it, vi } from "vitest";
import type { Options } from "express-rate-limit";

const redis = vi.hoisted(() => ({ client: null as null | { eval: () => Promise<[number, number]> } }));
vi.mock("./redis.js", () => ({ getRedis: () => redis.client }));
const { RedisRateLimitStore } = await import("./redisRateLimitStore.js");
const store = () => { const s = new RedisRateLimitStore("test"); s.init({ windowMs: 60_000 } as Options); return s; };

it.each([
  ["is unreachable", { eval: async () => { throw new Error("fetch failed"); } }],
  ["is not configured", null],
])("keeps counting attempts when Redis %s", async (_name, client) => {
  redis.client = client;
  const s = store();
  const hits = [];
  for (let i = 0; i < 3; i++) hits.push((await s.increment("1.2.3.4")).totalHits);
  expect(hits).toEqual([1, 2, 3]);
  expect((await s.increment("5.6.7.8")).totalHits).toBe(1);
});
it("uses the shared count while Redis works", async () => {
  redis.client = { eval: async () => [7, 30_000] };
  expect((await store().increment("1.2.3.4")).totalHits).toBe(7);
});
