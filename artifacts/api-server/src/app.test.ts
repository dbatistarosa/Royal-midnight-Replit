import http from "node:http";
import type { AddressInfo } from "node:net";
import { expect, it } from "vitest";
import app from "./app.js";

it("answers an unknown API address with a JSON 404, never with a page", async () => {
  const server: http.Server = app.listen(0);
  await new Promise((r) => server.once("listening", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  for (const [path, method] of [["/api/nothing-here", "GET"], ["/api/.env", "GET"], ["/api/nothing-here", "POST"]] as const) {
    const res = await fetch(base + path, { method });
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Not found" });
  }
  server.close();
});
