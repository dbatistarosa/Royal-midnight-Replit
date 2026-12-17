import { describe, expect, it } from "vitest";
import { passengerLink, reviewLink } from "./mailer";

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

describe("reviewLink", () => {
  const base = process.env.APP_URL ?? "https://royalmidnight.com";
  const google = "https://g.page/r/abc/review";

  it("sends guests without an account to the Google review link when set", () => {
    expect(reviewLink({ hasAccount: false, trackingToken: "t1", googleReviewUrl: google }, "/passenger/rides")).toBe(google);
  });

  it("falls back to the guest booking page when no Google link is set", () => {
    expect(reviewLink({ hasAccount: false, trackingToken: "t1", googleReviewUrl: null }, "/passenger/rides")).toBe(`${base}/booking-confirmation/t1`);
  });

  it("keeps account holders on their in-app review page", () => {
    expect(reviewLink({ hasAccount: true, trackingToken: "t1", googleReviewUrl: google }, "/passenger/rides/7")).toBe(`${base}/passenger/rides/7`);
  });
});
