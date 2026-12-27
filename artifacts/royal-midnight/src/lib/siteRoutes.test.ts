import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PUBLIC_ROUTES, sitemap } from "../../scripts/routes.mjs";

const root = path.resolve(__dirname, "../..");
const vercel = JSON.parse(readFileSync(path.resolve(root, "../../vercel.json"), "utf8"));
const app = readFileSync(path.join(root, "src/App.tsx"), "utf8");
const appRoutes = [...app.matchAll(/<Route path="([^"]+)"/g)].map((m) => m[1]!);
const shell = vercel.rewrites.find((r: { destination: string }) => r.destination === "/app.html").source as string;
const portals = /\(([^)]+)\)/.exec(shell)![1]!.split("|");
const isPortal = (p: string) => portals.includes(p.split("/")[1]!);

describe("site addresses", () => {
  it("serves every page of the app, prerendered or through the shell", () => {
    expect(appRoutes.length).toBeGreaterThan(40);
    expect(appRoutes.filter((r) => !PUBLIC_ROUTES.includes(r) && !isPortal(r))).toEqual([]);
  });
  it("prerenders only pages that exist", () => {
    expect(PUBLIC_ROUTES.filter((r) => !appRoutes.includes(r))).toEqual([]);
  });
  it("lets an unknown address be a 404 instead of the home page", () => {
    expect(vercel.rewrites.map((r: { destination: string }) => r.destination)).toEqual(["/api/index", "/app.html"]);
    expect(isPortal("/nothing-here")).toBe(false);
    expect(isPortal("/llms.txt")).toBe(false);
  });
  it("lists every public page in the sitemap", () => {
    expect(sitemap().match(/<loc>/g)).toHaveLength(PUBLIC_ROUTES.length);
    expect(sitemap()).toContain("<loc>https://www.royalmidnight.com/airports/fll</loc>");
  });
});

describe("page titles", () => {
  const files = ["home", "about", "services", "fleet", "pricing", "contact", "faq", "book", "terms", "privacy", "driver-app", "driver-agreement",
    "driver/onboarding", "services/airport-transfers", "services/hourly-chauffeur", "services/corporate", "services/events"];
  it.each(files)("%s fits in a search result", (file) => {
    const source = readFileSync(path.join(root, `src/pages/${file}.tsx`), "utf8");
    const seo = source.slice(source.indexOf("<PageSeo"));
    const title = /title=(?:\{tr\()?"([^"]+)"/.exec(seo)![1]!;
    const description = /description=(?:\{tr\()?"([^"]+)"/.exec(seo)![1]!;
    const full = title.includes("Royal Midnight") ? title : `${title} | Royal Midnight`;
    expect(full.length, full).toBeLessThanOrEqual(60);
    expect(description.length, description).toBeLessThanOrEqual(155);
  });
});
