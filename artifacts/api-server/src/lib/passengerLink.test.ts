import { describe, expect, it } from "vitest";
import { passengerLink } from "./mailer";

describe("passengerLink", () => {
  const base = process.env.APP_URL ?? "https://royalmidnight.com";

  it("sends guests to the public tracking page", () => {
    expect(passengerLink({ hasAccount: false, trackingToken: "abc123" }, "/passenger/rides")).toBe(
      `${base}/booking-confirmation/abc123`,
    );
  });

  it("keeps the account page for passengers with an account", () => {
    expect(passengerLink({ hasAccount: true, trackingToken: "abc123" }, "/passenger/rides/7")).toBe(`${base}/passenger/rides/7`);
  });

  it("falls back to the account page when the booking data is incomplete", () => {
    expect(passengerLink({}, "/passenger/rides")).toBe(`${base}/passenger/rides`);
    expect(passengerLink({ hasAccount: false, trackingToken: null }, "/passenger/rides")).toBe(`${base}/passenger/rides`);
  });
});
