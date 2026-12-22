import { expect, it } from "vitest";
import { bookingPayerId } from "./paymentOwner.js";

it("charges later amounts to whoever booked and paid, not to the traveler", () => {
  expect(bookingPayerId({ userId: 8, bookedByUserId: 3 })).toBe(3);
  expect(bookingPayerId({ userId: 8, bookedByUserId: null })).toBe(8);
  expect(bookingPayerId({ userId: null, bookedByUserId: null })).toBeNull();
});
