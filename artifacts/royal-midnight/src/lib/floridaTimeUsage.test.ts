import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const SRC = path.resolve(import.meta.dirname, "..");
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return files(full);
    return /\.tsx?$/.test(name) && !/\.test\./.test(name) ? [full] : [];
  });

/** Each of these reads or prints a pickup on the device's clock. */
const DEVICE_CLOCK = [
  /\bformat\(\s*(new Date|parseISO)\([^)]*pickupAt/i,
  /new Date\([^)]*pickupAt\)\.toISOString\(\)/i,
  /T\$\{[^}]*[tT]ime\}(:00)?`\)/,
  /new Date\([^)]*pickupAt\)\.toLocale\w*\((?![^)]*timeZone)/i,
];

describe("pickup times never go through the device's time zone", () => {
  it("uses lib/floridaTime everywhere a pickup is entered or shown", () => {
    const offenders = files(SRC).flatMap((file) =>
      readFileSync(file, "utf8")
        .split("\n")
        .flatMap((line, i) => (DEVICE_CLOCK.some((p) => p.test(line)) ? [`${path.relative(SRC, file)}:${i + 1}`] : [])),
    );
    expect(offenders).toEqual([]);
  });
});
