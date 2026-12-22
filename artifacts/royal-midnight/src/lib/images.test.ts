import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { fitWithin, photoUrl } from "./images";

const UPLOADED = "/api/storage/public-objects/fleet/abc.jpg";

describe("photoUrl", () => {
  it("serves uploaded photos through the resizer", () => {
    expect(photoUrl(UPLOADED, 1200, true)).toBe(
      "/_vercel/image?url=%2Fapi%2Fstorage%2Fpublic-objects%2Ffleet%2Fabc.jpg&w=1200&q=75",
    );
  });
  it("leaves other images and local development alone", () => {
    expect(photoUrl("/suv.webp", 1200, true)).toBe("/suv.webp");
    expect(photoUrl("https://example.com/a.jpg", 1200, true)).toBe("https://example.com/a.jpg");
    expect(photoUrl(UPLOADED, 1200, false)).toBe(UPLOADED);
  });
  it("only asks for sizes and paths vercel.json allows", () => {
    const { images } = JSON.parse(readFileSync(path.resolve(__dirname, "../../../../vercel.json"), "utf8"));
    expect(images.sizes).toEqual(expect.arrayContaining([640, 1200]));
    expect(images.localPatterns).toEqual([{ pathname: "/api/storage/public-objects/**", search: "" }]);
  });
});

describe("fitWithin", () => {
  it("shrinks to the limit keeping the shape", () => {
    expect(fitWithin(4200, 2800, 1400)).toEqual({ width: 1400, height: 933 });
    expect(fitWithin(2000, 4000, 1400)).toEqual({ width: 700, height: 1400 });
  });
  it("never enlarges", () => {
    expect(fitWithin(800, 600, 1400)).toEqual({ width: 800, height: 600 });
  });
});

describe("bundled images", () => {
  const src = path.resolve(__dirname, "..");
  it("keeps the logo under 30 KB", () => {
    expect(statSync(path.join(src, "assets/logo.webp")).size).toBeLessThan(30 * 1024);
  });
  it("does not load the 1 MB logo anywhere", () => {
    const files = readdirSync(src, { recursive: true, encoding: "utf8" }).filter((f) => /\.tsx$/.test(f));
    const heavy = files.filter((f) => readFileSync(path.join(src, f), "utf8").includes("royal-midnight-logo-transparent.png"));
    expect(heavy).toEqual([]);
  });
});
