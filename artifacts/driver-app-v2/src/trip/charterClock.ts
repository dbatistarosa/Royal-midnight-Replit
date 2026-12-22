/**
 * The clock of an hourly trip. It runs from the moment the chauffeur starts the
 * trip, not from the booked time: four hours started at 9:45 end at 1:45.
 *
 * lib/hourlyOverage.ts on the server decides what is charged; the test next to
 * this file checks both agree.
 */
export const GRACE_MINUTES = 20;

export type CharterClock = {
  state: "running" | "grace" | "billing";
  endsAt: Date;
  elapsed: string;
  remainingMinutes: number;
  overtimeMinutes: number;
  graceLeftMinutes: number;
  extraHours: number;
};

const pad = (n: number) => String(n).padStart(2, "0");

export function charterClock({ startedAt, charterHours, now }: {
  startedAt: string | null;
  charterHours: number | null;
  now: number;
}): CharterClock | null {
  const started = startedAt ? Date.parse(startedAt) : NaN;
  const booked = Number(charterHours) * 60;
  if (Number.isNaN(started) || !(booked > 0)) return null;

  const elapsedSeconds = Math.max(0, Math.floor((now - started) / 1000));
  const usedMinutes = Math.floor(elapsedSeconds / 60);
  const overtimeMinutes = Math.max(0, usedMinutes - booked);
  return {
    state: overtimeMinutes === 0 ? "running" : overtimeMinutes <= GRACE_MINUTES ? "grace" : "billing",
    endsAt: new Date(started + booked * 60_000),
    elapsed: [Math.floor(usedMinutes / 60), usedMinutes % 60, elapsedSeconds % 60].map(pad).join(":"),
    remainingMinutes: Math.max(0, booked - usedMinutes),
    overtimeMinutes,
    graceLeftMinutes: Math.max(0, GRACE_MINUTES - overtimeMinutes),
    extraHours: overtimeMinutes > GRACE_MINUTES ? Math.ceil(overtimeMinutes / 60) : 0,
  };
}

/** "1:45 PM" on a Florida clock, whatever zone the phone is in. */
export function floridaClockTime(date: Date): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" })
    .format(date)
    .replace(/\s/g, " ");
}

/** bookings.waypoints is stored as a JSON array of addresses. */
export function parseStops(waypoints: string | null | undefined): string[] {
  if (!waypoints) return [];
  try {
    const stops: unknown = JSON.parse(waypoints);
    return Array.isArray(stops) ? stops.filter((s): s is string => typeof s === "string" && s.trim() !== "") : [];
  } catch {
    return [];
  }
}
