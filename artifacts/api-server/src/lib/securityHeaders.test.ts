import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { CONTENT_SECURITY_POLICY } from "./securityHeaders";

describe("Content-Security-Policy (CN-014)", () => {
  it("is identical on Vercel and on the Express/Railway host", () => {
    const vercel = JSON.parse(
      readFileSync(path.resolve(__dirname, "../../../../vercel.json"), "utf8"),
    ) as { headers: Array<{ headers: Array<{ key: string; value: string }> }> };
    const value = vercel.headers
      .flatMap((h) => h.headers)
      .find((h) => h.key === "Content-Security-Policy")?.value;
    expect(value).toBe(CONTENT_SECURITY_POLICY);
  });

  it("does not allow images from any https origin", () => {
    expect(CONTENT_SECURITY_POLICY).not.toMatch(/img-src[^;]*\shttps:(\s|;)/);
  });
});
