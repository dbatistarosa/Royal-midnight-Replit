import assert from "node:assert/strict";
import { test } from "node:test";

import { computeHourlyOverage } from "../../../api-server/src/lib/hourlyOverage.ts";
import { charterClock, floridaClockTime, parseStops } from "./charterClock.ts";

const startedAt = "2026-10-06T13:45:00.000Z"; // 9:45 AM in Florida, for a 10:00 booking
const at = (minutes, seconds = 0) => Date.parse(startedAt) + minutes * 60_000 + seconds * 1000;
const clock = (now) => charterClock({ startedAt, charterHours: 4, now });

test("the block ends the booked hours after the trip really started", () => {
  assert.equal(floridaClockTime(clock(at(0)).endsAt), "1:45 PM");
});

test("counts up, and down to the end of the block", () => {
  const c = clock(at(90, 5));
  assert.deepEqual([c.state, c.elapsed, c.remainingMinutes], ["running", "01:30:05", 150]);
});

test("the first 20 minutes over are free, then whole hours are added", () => {
  assert.deepEqual([clock(at(260)).state, clock(at(260)).graceLeftMinutes, clock(at(260)).extraHours], ["grace", 0, 0]);
  assert.deepEqual([clock(at(261)).state, clock(at(261)).extraHours], ["billing", 1]);
  assert.equal(clock(at(300)).extraHours, 1);
  assert.equal(clock(at(301)).extraHours, 2);
});

test("agrees with what the server will bill, minute by minute", () => {
  for (let minute = 0; minute <= 480; minute++) {
    const billed = computeHourlyOverage({ startedAt, endedAt: new Date(at(minute, 59)), contractedHours: 4, hourlyRate: 100 });
    assert.equal(clock(at(minute, 59)).extraHours, billed.billedHours, `minute ${minute}`);
  }
});

test("shows nothing before the trip starts or without booked hours", () => {
  assert.equal(charterClock({ startedAt: null, charterHours: 4, now: 0 }), null);
  assert.equal(charterClock({ startedAt, charterHours: null, now: 0 }), null);
});

test("reads the stops the booking carries", () => {
  assert.deepEqual(parseStops('["Prime 112, Miami Beach"," "]'), ["Prime 112, Miami Beach"]);
  assert.deepEqual(parseStops(null), []);
  assert.deepEqual(parseStops("not json"), []);
});
