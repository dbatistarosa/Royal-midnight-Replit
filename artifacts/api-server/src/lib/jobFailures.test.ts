import { expect, it } from "vitest";
import { JobFailures } from "./jobFailures.js";

it("lets the remaining work finish, then fails with every reason", async () => {
  const failures = new JobFailures("reminders");
  const done: number[] = [];
  for (const n of [1, 2, 3]) await failures.guard(`booking ${n}`, async () => { if (n !== 2) return void done.push(n); throw new Error("mail down"); });
  expect(done).toEqual([1, 3]);
  expect(() => failures.throwIfAny()).toThrow("reminders: booking 2: mail down");
});
it("stays quiet when nothing failed", () => {
  expect(() => new JobFailures("reminders").throwIfAny()).not.toThrow();
});
