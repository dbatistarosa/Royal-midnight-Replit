import { afterEach, describe, expect, it, vi } from "vitest";
import { startAnalytics, track, trackPage } from "./analytics";

function fakePage() {
  const scripts: string[] = [];
  const win = { location: { origin: "https://www.royalmidnight.com" } } as unknown as Record<string, unknown>;
  vi.stubGlobal("window", win);
  vi.stubGlobal("document", {
    createElement: () => ({}),
    head: { appendChild: (el: { src: string }) => scripts.push(el.src) },
  });
  return { win, scripts, sent: () => ((win["dataLayer"] as ArrayLike<unknown>[]) ?? []).map((a) => Array.from(a)) };
}
afterEach(() => { vi.unstubAllGlobals(); startAnalytics(undefined); });

describe("analytics", () => {
  it("does nothing until a measurement ID is configured", () => {
    const page = fakePage();
    startAnalytics(undefined);
    track("begin_checkout", { value: 10 });
    trackPage("/book");
    expect(page.scripts).toEqual([]);
    expect(page.sent()).toEqual([]);
  });
  it("refuses something that is not a measurement ID", () => {
    const page = fakePage();
    startAnalytics("<script>");
    expect(page.scripts).toEqual([]);
  });
  it("does not load inside the portals", () => {
    const page = fakePage();
    startAnalytics("G-ABC123", "/admin/bookings");
    expect(page.scripts).toEqual([]);
  });
  it("sends the booking events", () => {
    const page = fakePage();
    startAnalytics("G-ABC123");
    track("purchase", { value: 88.74, currency: "USD", transaction_id: "25" });
    expect(page.scripts).toEqual(["https://www.googletagmanager.com/gtag/js?id=G-ABC123"]);
    expect(page.sent().at(-1)).toEqual(["event", "purchase", { value: 88.74, currency: "USD", transaction_id: "25" }]);
  });
  it("never sends the secret in a link, and ignores the portals", () => {
    const page = fakePage();
    startAnalytics("G-ABC123");
    trackPage("/booking-confirmation/s3cret");
    trackPage("/admin/bookings");
    const pages = page.sent().filter((a) => a[1] === "page_view");
    expect(pages).toHaveLength(1);
    expect(JSON.stringify(page.sent())).not.toContain("s3cret");
    expect(JSON.stringify(pages)).toContain("/booking-confirmation/[token]");
  });
});
