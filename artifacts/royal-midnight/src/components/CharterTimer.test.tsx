import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { CharterTimer } from "./CharterTimer";

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

describe("CharterTimer", () => {
  it("shows when the booked hours end, counted from the real start, on a Florida clock", () => {
    vi.setSystemTime(new Date("2026-10-06T15:00:00Z"));
    const html = renderToStaticMarkup(<CharterTimer startedAt="2026-10-06T13:45:00Z" charterHours={4} />);
    expect(html).toContain("Started at 9:45 AM");
    expect(html).toContain("ends at 1:45 PM");
  });
});
